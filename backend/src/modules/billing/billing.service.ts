import crypto from "node:crypto";

import { Prisma } from "../../generated/prisma/client";

import { env } from "../../config";
import { prisma } from "../../config/prisma";
import { AppError } from "../../shared/errors/AppError";
import { billingRepository, type InvoiceRecord } from "./billing.repository";
import type {
  BillingActor,
  CreateInvoiceInput,
  ListInvoicesFilters,
  RecordPaymentInput,
  ReissueInvoiceInput,
  UpdateInvoiceInput,
  VoidInvoiceInput,
} from "./billing.types";

const BILLING_ROLES = ["ADMIN", "MANAGER", "CASHIER"] as const;
const DISCOUNT_ROLES = ["ADMIN", "MANAGER"] as const;
const VOID_ROLES = ["ADMIN", "MANAGER"] as const;
const ZERO = new Prisma.Decimal("0");

const ensureBillingAccess = (actor: BillingActor) => {
  if (!BILLING_ROLES.includes(actor.role.name as (typeof BILLING_ROLES)[number])) {
    throw new AppError("Forbidden", 403);
  }
};

const ensureReadAccess = ensureBillingAccess;

const ensureDiscountAccess = (actor: BillingActor) => {
  if (!DISCOUNT_ROLES.includes(actor.role.name as (typeof DISCOUNT_ROLES)[number])) {
    throw new AppError("Only ADMIN and MANAGER can apply discounts", 403);
  }
};

const ensureVoidAccess = (actor: BillingActor) => {
  if (!VOID_ROLES.includes(actor.role.name as (typeof VOID_ROLES)[number])) {
    throw new AppError("Forbidden", 403);
  }
};

const ensureReissueAccess = (actor: BillingActor) => {
  if (!DISCOUNT_ROLES.includes(actor.role.name as (typeof DISCOUNT_ROLES)[number])) {
    throw new AppError("Forbidden", 403);
  }
};

const ensureReissueEnabled = () => {
  if (!env.BILLING_INVOICE_REISSUE_ENABLED) {
    throw new AppError("Invoice reissue is not enabled", 404);
  }
};

const decimal = (value: Prisma.Decimal | number | string) =>
  value instanceof Prisma.Decimal ? value : new Prisma.Decimal(String(value));

const money = (value: Prisma.Decimal | number | string) =>
  decimal(value).toDecimalPlaces(2);

const add = (...values: Array<Prisma.Decimal | number | string>) =>
  values.reduce<Prisma.Decimal>((total, value) => total.add(decimal(value)), ZERO);

const isUniqueConstraintError = (
  error: unknown
): error is Prisma.PrismaClientKnownRequestError =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";

const uniqueConstraintTarget = (error: Prisma.PrismaClientKnownRequestError) =>
  typeof error.meta?.target === "string" ? error.meta.target : null;

type IdempotencyPayment = Pick<
  NonNullable<Awaited<ReturnType<typeof billingRepository.findPaymentByIdempotencyKey>>>,
  "invoiceId" | "amount" | "method" | "reference"
>;

const ensureIdempotentPayment = (
  existing: IdempotencyPayment,
  invoiceId: string,
  input: RecordPaymentInput,
  amount: Prisma.Decimal
) => {
  const sameDetails =
    existing.invoiceId === invoiceId &&
    money(existing.amount).equals(amount) &&
    existing.method === input.method &&
    existing.reference === (input.reference ?? null);

  if (!sameDetails) {
    throw new AppError("Idempotency key conflicts with an existing payment", 409);
  }

  return existing;
};

const generateInvoiceNumber = () => {
  const now = new Date();
  const date = [
    now.getUTCFullYear(),
    String(now.getUTCMonth() + 1).padStart(2, "0"),
    String(now.getUTCDate()).padStart(2, "0"),
  ].join("");
  return `INV-${date}-${crypto.randomBytes(6).toString("hex").toUpperCase()}`;
};

const ensureActiveOrder = (order: Awaited<ReturnType<typeof billingRepository.findOrderWithItems>>) => {
  if (!order || order.deletedAt !== null) throw new AppError("Order not found", 404);
  return order;
};

const ensureActiveInvoice = (
  invoice: Awaited<ReturnType<typeof billingRepository.findHistoricalInvoiceById>>
) => {
  if (!invoice) throw new AppError("Invoice not found", 404);
  return invoice;
};

const presentInvoice = <T extends NonNullable<Awaited<
  ReturnType<typeof billingRepository.findHistoricalInvoiceById>
>>>(invoice: T) => {
  const { replacementInvoice, ...invoiceFields } = invoice;
  return {
    ...invoiceFields,
    replacementInvoiceId: replacementInvoice?.id ?? null,
    taxableAmount: money(decimal(invoice.subtotal).sub(decimal(invoice.discountAmount))),
    items: invoice.items.map((item) => ({
      ...item,
      lineTotal: item.lineSubtotal,
    })),
  };
};

type ActiveDiscount = Awaited<ReturnType<typeof billingRepository.listActiveDiscounts>>[number];

const discountEligibilityError = (discount: ActiveDiscount, now: Date) => {
  if (discount.validFrom && discount.validFrom > now) {
    return "Discount is not yet valid";
  }
  if (discount.validTo && discount.validTo < now) {
    return "Discount has expired";
  }

  const value = decimal(discount.value);
  if (discount.type === "PERCENTAGE" && (value.lt(ZERO) || value.gt(100))) {
    return "Invalid percentage discount";
  }
  if (discount.type === "FLAT" && value.lt(ZERO)) {
    return "Invalid flat discount";
  }
  return null;
};

const calculateDiscount = (subtotal: Prisma.Decimal, discount: ActiveDiscount) => {
  const error = discountEligibilityError(discount, new Date());
  if (error) throw new AppError(error, 409);

  const value = decimal(discount.value);
  const amount = discount.type === "PERCENTAGE"
    ? subtotal.mul(value).div(100)
    : value;
  const result = money(amount);
  if (result.gt(subtotal)) throw new AppError("Discount cannot exceed subtotal", 409);
  return result;
};

const calculateTotals = async (
  subtotal: Prisma.Decimal,
  discountId: string | undefined,
  discountReason: string | undefined,
  tx: Prisma.TransactionClient,
  taxSnapshot?: { taxId: string | null; taxRate: Prisma.Decimal },
) => {
  let discountAmount = ZERO;
  let taxId: string | null = null;
  let taxRate = ZERO;
  let taxAmount = ZERO;

  if (discountId) {
    if (!discountReason) throw new AppError("Discount reason is required", 400);
    const discount = await billingRepository.findActiveDiscount(tx, discountId);
    if (!discount) throw new AppError("Discount not found or inactive", 404);
    discountAmount = calculateDiscount(subtotal, discount);
  }

  if (taxSnapshot) {
    taxId = taxSnapshot.taxId;
    taxRate = taxSnapshot.taxRate;
  } else {
    const activeTaxes = await billingRepository.findActiveTaxes(tx);
    if (activeTaxes.length > 1) {
      throw new AppError("Multiple active tax records create a configuration conflict", 409);
    }
    if (activeTaxes.length === 1) {
      taxId = activeTaxes[0].id;
      taxRate = decimal(activeTaxes[0].rate);
    }
  }
  if (taxRate.lt(ZERO) || taxRate.gt(100)) {
    throw new AppError("The active tax rate must be between 0 and 100", 409);
  }

  const taxable = money(subtotal.sub(discountAmount));
  taxAmount = money(taxable.mul(taxRate).div(100));
  const total = money(taxable.add(taxAmount));

  return {
    discountId: discountId ?? null,
    discountAmount,
    discountReason: discountId ? discountReason ?? null : null,
    taxId,
    taxRate: money(taxRate),
    taxAmount,
    total,
  };
};

const settleOrder = async (tx: Prisma.TransactionClient, orderId: string) => {
  const order = await billingRepository.updateOrderStatus(tx, orderId, "PAID");
  if (order.orderType !== "DINE_IN" || !order.tableId) return;

  const [table] = await billingRepository.lockDiningTableById(tx, order.tableId);
  if (!table || table.deletedAt !== null || table.status !== "OCCUPIED") return;

  const activeOrder = await billingRepository.findActiveOrderOnTableForUpdate(
    tx, order.tableId, order.id
  );
  if (!activeOrder) await billingRepository.updateTableStatus(tx, order.tableId, "AVAILABLE");
};

const snapshotOrderItems = (
  order: NonNullable<Awaited<ReturnType<typeof billingRepository.findOrderWithItems>>>,
) => {
  let subtotal = ZERO;
  const items = order.items.map((item) => {
    const unitPrice = money(item.price);
    const lineSubtotal = money(unitPrice.mul(item.quantity));
    const modifierAmount = money(
      item.modifiers.reduce(
        (total, modifier) => total.add(decimal(modifier.priceAdjustment)),
        ZERO
      )
    );
    subtotal = add(subtotal, lineSubtotal);
    return {
      orderItemId: item.id,
      variantId: item.variantId,
      itemName: item.variant.menuItem.name,
      variantName: item.variant.name,
      quantity: item.quantity,
      unitPrice,
      modifierAmount,
      lineSubtotal,
    };
  });
  return { subtotal: money(subtotal), items };
};

const invoiceAuditSnapshot = (
  invoice: NonNullable<Awaited<ReturnType<typeof billingRepository.findHistoricalInvoiceById>>>,
): Prisma.InputJsonObject => ({
  id: invoice.id,
  orderId: invoice.orderId,
  invoiceNumber: invoice.invoiceNumber,
  status: invoice.status,
  subtotal: invoice.subtotal.toString(),
  taxRate: invoice.taxRate.toString(),
  taxAmount: invoice.taxAmount.toString(),
  discountAmount: invoice.discountAmount.toString(),
  totalAmount: invoice.totalAmount.toString(),
  amountPaid: invoice.amountPaid.toString(),
  amountDue: invoice.amountDue.toString(),
});

const withLockedInvoice = async <T>(
  invoiceId: string,
  mutate: (tx: Prisma.TransactionClient, invoice: InvoiceRecord) => Promise<T>,
) => {
  // Resolve only the lock target outside the transaction. Under REPEATABLE READ
  // an ordinary read before waiting on the order would pin a stale snapshot.
  const target = await billingRepository.findInvoiceOrderId(prisma, invoiceId);
  if (!target) throw new AppError("Invoice not found", 404);

  return prisma.$transaction(async (tx) => {
    await billingRepository.lockOrderById(tx, target.orderId);
    const locked = await billingRepository.lockInvoiceById(tx, invoiceId);
    if (!locked) throw new AppError("Invoice not found", 404);
    if (locked.orderId !== target.orderId) {
      throw new AppError("Invoice order changed during billing operation", 409);
    }
    // First consistent read: both locks are held, including through settlement.
    const invoice = ensureActiveInvoice(await billingRepository.findHistoricalInvoiceById(tx, invoiceId));
    return mutate(tx, invoice);
  });
};

const ensureReplacementLineageIntegrity = async (
  tx: Prisma.TransactionClient,
  invoice: NonNullable<Awaited<ReturnType<typeof billingRepository.findHistoricalInvoiceById>>>,
) => {
  const seen = new Set([invoice.id]);
  let predecessorId = invoice.replacesInvoiceId;
  while (predecessorId) {
    if (seen.has(predecessorId)) {
      throw new AppError("Invoice replacement lineage contains a cycle", 409);
    }
    seen.add(predecessorId);
    const predecessor = await billingRepository.findHistoricalInvoiceById(tx, predecessorId);
    if (!predecessor) {
      throw new AppError("Invoice replacement lineage is incomplete", 409);
    }
    if (predecessor.orderId !== invoice.orderId) {
      throw new AppError("Replacement invoices must belong to the same order", 409);
    }
    predecessorId = predecessor.replacesInvoiceId;
  }
};

export const billingService = {
  async listDiscounts(actor: BillingActor) {
    ensureDiscountAccess(actor);
    const discounts = await billingRepository.listActiveDiscounts(prisma);
    const now = new Date();
    return discounts
      .filter((discount) => discountEligibilityError(discount, now) === null)
      .map(({ id, name, type, value }) => ({ id, name, type, value }));
  },

  async listInvoices(
    actor: BillingActor,
    filters: ListInvoicesFilters
  ) {
    ensureReadAccess(actor);

    const page = Math.max(1, Math.floor(filters.page));
    const limit = Math.min(100, Math.max(1, Math.floor(filters.limit)));
    const where: Prisma.InvoiceWhereInput = {};
    if (filters.status) where.status = filters.status;
    if (filters.orderId) where.orderId = filters.orderId;
    if (filters.invoiceNumber) where.invoiceNumber = { contains: filters.invoiceNumber };
    if (filters.orderType) where.order = { orderType: filters.orderType };
    if (filters.from || filters.to) {
      where.createdAt = {
        ...(filters.from ? { gte: filters.from } : {}),
        ...(filters.to ? { lte: filters.to } : {}),
      };
    }

    const [total, invoices] = await prisma.$transaction([
      billingRepository.countInvoices(prisma, where),
      billingRepository.listInvoices(prisma, {
        where,
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    return {
      invoices: invoices.map(presentInvoice),
      pagination: {
        page,
        limit,
        total,
        totalPages: total === 0 ? 0 : Math.ceil(total / limit),
      },
    };
  },

  async getInvoice(actor: BillingActor, invoiceId: string) {
    ensureReadAccess(actor);
    return presentInvoice(
      ensureActiveInvoice(await billingRepository.findHistoricalInvoiceById(prisma, invoiceId))
    );
  },

  async getInvoiceByOrderId(actor: BillingActor, orderId: string) {
    ensureReadAccess(actor);
    const current = await billingRepository.findCurrentInvoiceByOrderId(prisma, orderId);
    return presentInvoice(
      ensureActiveInvoice(
        current ??
          await billingRepository.findLatestUnreplacedVoidedInvoiceByOrderId(prisma, orderId)
      )
    );
  },

  async getPaymentHistory(actor: BillingActor, invoiceId: string) {
    ensureReadAccess(actor);
    ensureActiveInvoice(await billingRepository.findHistoricalInvoiceById(prisma, invoiceId));
    return billingRepository.findPaymentsByInvoiceId(prisma, invoiceId);
  },

  async getInvoiceSummary(actor: BillingActor, invoiceId: string) {
    ensureReadAccess(actor);
    const invoice = ensureActiveInvoice(
      await billingRepository.findHistoricalInvoiceById(prisma, invoiceId)
    );
    return {
      invoiceId: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      replacesInvoiceId: invoice.replacesInvoiceId,
      replacementInvoiceId: invoice.replacementInvoice?.id ?? null,
      status: invoice.status,
      subtotal: invoice.subtotal,
      discountAmount: invoice.discountAmount,
      taxableAmount: money(decimal(invoice.subtotal).sub(decimal(invoice.discountAmount))),
      taxAmount: invoice.taxAmount,
      totalAmount: invoice.totalAmount,
      paidAmount: invoice.amountPaid,
      outstandingAmount: invoice.amountDue,
    };
  },

  async createInvoice(actor: BillingActor, input: CreateInvoiceInput) {
    ensureBillingAccess(actor);
    if (input.discountId) ensureDiscountAccess(actor);
    if (input.discountReason && !input.discountId) {
      throw new AppError("A discount is required when providing a discount reason", 400);
    }

    const invoice = await prisma.$transaction(async (tx) => {
      await billingRepository.lockOrderById(tx, input.orderId);
      const order = ensureActiveOrder(await billingRepository.findOrderWithItems(tx, input.orderId));
      if (order.status !== "COMPLETED") {
        throw new AppError("Only COMPLETED orders can be invoiced", 409);
      }

      // Creation and recovery share the order lock. Even a void consumes the
      // initial creation path permanently, regardless of the recovery flag.
      const existing = await billingRepository.findInitialInvoiceDuplicate(tx, input.orderId);
      if (existing) throw new AppError("Invoice already exists for this order", 409);

      const { subtotal, items: itemData } = snapshotOrderItems(order);

      const totals = await calculateTotals(
        subtotal,
        input.discountId,
        input.discountReason,
        tx
      );
      const amountDue = totals.total;
      const status = amountDue.eq(ZERO) ? "PAID" : "OPEN";

      let invoice: Awaited<ReturnType<typeof billingRepository.createInvoice>> | undefined;
      for (let attempt = 0; attempt < 5 && !invoice; attempt += 1) {
        try {
          invoice = await billingRepository.createInvoice(tx, {
            orderId: order.id,
            discountId: totals.discountId,
            taxId: totals.taxId,
            invoiceNumber: generateInvoiceNumber(),
            status,
            subtotal,
            taxAmount: totals.taxAmount,
            discountAmount: totals.discountAmount,
            totalAmount: totals.total,
            amountPaid: ZERO,
            amountDue,
            changeAmount: ZERO,
            discountReason: totals.discountReason,
            taxRate: totals.taxRate,
            createdById: actor.id,
          });
        } catch (error) {
          if (!isUniqueConstraintError(error)) throw error;
          const target = uniqueConstraintTarget(error);
          if (target === "invoice_nonVoidOrderId_key") {
            throw new AppError("Invoice already exists for this order", 409);
          }
          if (target !== "invoice_invoiceNumber_key") throw error;
        }
      }
      if (!invoice) {
        throw new AppError("Could not allocate a unique invoice number", 503);
      }

      await billingRepository.createInvoiceItems(tx, itemData.map((item) => ({
        ...item,
        invoiceId: invoice.id,
      })));
      if (status === "PAID") await settleOrder(tx, order.id);
      return ensureActiveInvoice(await billingRepository.findHistoricalInvoiceById(tx, invoice.id));
    });
    return presentInvoice(invoice);
  },

  async reissueInvoice(actor: BillingActor, invoiceId: string, input: ReissueInvoiceInput) {
    ensureReissueAccess(actor);
    ensureReissueEnabled();

    return withLockedInvoice(invoiceId, async (tx, predecessor) => {
      if (predecessor.status !== "VOID") {
        throw new AppError("Only voided invoices can be reissued", 409);
      }
      if (!decimal(predecessor.amountPaid).eq(ZERO) || predecessor.payments.length > 0) {
        throw new AppError("Invoices with payment activity cannot be reissued", 409);
      }
      if (await billingRepository.findReplacementInvoiceByPredecessorId(tx, predecessor.id)) {
        throw new AppError("Invoice has already been reissued", 409);
      }
      await ensureReplacementLineageIntegrity(tx, predecessor);
      const latestUnreplacedVoid =
        await billingRepository.findLatestUnreplacedVoidedInvoiceByOrderId(tx, predecessor.orderId);
      if (!latestUnreplacedVoid || latestUnreplacedVoid.id !== predecessor.id) {
        throw new AppError("Only the latest unreplaced void invoice can be reissued", 409);
      }

      const order = ensureActiveOrder(
        await billingRepository.findOrderWithItems(tx, predecessor.orderId)
      );
      if (order.id !== predecessor.orderId || order.status !== "COMPLETED") {
        throw new AppError("Only invoices for completed orders can be reissued", 409);
      }
      if (await billingRepository.findCurrentInvoiceByOrderId(tx, order.id)) {
        throw new AppError("A current invoice already exists for this order", 409);
      }

      const { discountId, discountReason } = input;
      if (discountId && !discountReason) {
        throw new AppError("Discount reason is required", 400);
      }
      if (!discountId && discountReason) {
        throw new AppError("A discount is required when providing a discount reason", 400);
      }

      const { subtotal, items: itemData } = snapshotOrderItems(order);
      const totals = await calculateTotals(
        subtotal,
        discountId ?? undefined,
        discountReason ?? undefined,
        tx,
        { taxId: predecessor.taxId, taxRate: decimal(predecessor.taxRate) }
      );
      const status = totals.total.eq(ZERO) ? "PAID" : "OPEN";

      let replacement: Awaited<ReturnType<typeof billingRepository.createInvoice>> | undefined;
      for (let attempt = 0; attempt < 5 && !replacement; attempt += 1) {
        try {
          replacement = await billingRepository.createInvoice(tx, {
            orderId: order.id,
            replacesInvoiceId: predecessor.id,
            discountId: totals.discountId,
            taxId: totals.taxId,
            invoiceNumber: generateInvoiceNumber(),
            status,
            subtotal,
            taxAmount: totals.taxAmount,
            discountAmount: totals.discountAmount,
            totalAmount: totals.total,
            amountPaid: ZERO,
            amountDue: totals.total,
            changeAmount: ZERO,
            discountReason: totals.discountReason,
            taxRate: money(predecessor.taxRate),
            createdById: actor.id,
          });
        } catch (error) {
          if (!isUniqueConstraintError(error)) throw error;
          const target = uniqueConstraintTarget(error);
          if (target === "invoice_invoiceNumber_key") continue;
          if (target === "invoice_nonVoidOrderId_key") {
            throw new AppError("A current invoice already exists for this order", 409);
          }
          if (target === "invoice_replacesInvoiceId_key") {
            throw new AppError("Invoice has already been reissued", 409);
          }
          throw error;
        }
      }
      if (!replacement) {
        throw new AppError("Could not allocate a unique invoice number", 503);
      }
      const savedReplacement = replacement;

      await billingRepository.createInvoiceItems(tx, itemData.map((item) => ({
        ...item,
        invoiceId: savedReplacement.id,
      })));
      await billingRepository.createInvoiceReissuedAudit(tx, {
        employeeId: actor.id,
        action: "INVOICE_REISSUED",
        entityType: "INVOICE",
        entityId: savedReplacement.id,
        oldValue: invoiceAuditSnapshot(predecessor),
        newValue: {
          ...invoiceAuditSnapshot(savedReplacement),
          recoveryReason: input.recoveryReason,
        },
      });
      if (status === "PAID") await settleOrder(tx, order.id);

      return presentInvoice(
        ensureActiveInvoice(
          await billingRepository.findHistoricalInvoiceById(tx, savedReplacement.id)
        )
      );
    });
  },

  async updateInvoice(actor: BillingActor, invoiceId: string, input: UpdateInvoiceInput) {
    ensureBillingAccess(actor);
    if (input.discountId !== undefined || input.discountReason !== undefined) {
      ensureDiscountAccess(actor);
    }

    return withLockedInvoice(invoiceId, async (tx, invoice) => {
      if (invoice.status !== "OPEN") {
        throw new AppError("Only OPEN invoices can be edited", 409);
      }

      const nextDiscountId = input.discountId === undefined
        ? invoice.discountId
        : input.discountId;
      const nextDiscountReason = input.discountReason === undefined
        ? invoice.discountReason
        : input.discountReason;

      if (nextDiscountId && !nextDiscountReason) {
        throw new AppError("Discount reason is required", 400);
      }

      const totals = await calculateTotals(
        decimal(invoice.subtotal),
        nextDiscountId ?? undefined,
        nextDiscountReason ?? undefined,
        tx,
        invoice.replacesInvoiceId
          ? { taxId: invoice.taxId, taxRate: decimal(invoice.taxRate) }
          : undefined
      );

      const settle = totals.total.eq(ZERO);
      if (settle && (!invoice.amountPaid.eq(ZERO) || invoice.payments.length > 0)) {
        throw new AppError("Cannot settle a zero-total invoice with prior payments", 409);
      }

      const updated = await billingRepository.updateInvoice(tx, invoice.id, {
        ...(settle ? { status: "PAID", changeAmount: ZERO } : {}),
        discountId: totals.discountId,
        taxId: totals.taxId,
        taxAmount: totals.taxAmount,
        discountAmount: totals.discountAmount,
        totalAmount: totals.total,
        amountDue: totals.total,
        taxRate: totals.taxRate,
        discountReason: totals.discountReason,
      });
      if (settle) await settleOrder(tx, invoice.orderId);
      return presentInvoice(updated);
    });
  },

  async recordPayment(actor: BillingActor, invoiceId: string, input: RecordPaymentInput) {
    ensureBillingAccess(actor);
    const amount = money(input.amount);
    if (amount.lte(ZERO)) throw new AppError("Amount must be greater than 0", 400);

    return withLockedInvoice(invoiceId, async (tx, invoice) => {
      const existingPayment = await billingRepository.findPaymentByIdempotencyKey(tx, input.idempotencyKey);
      if (existingPayment) {
        return ensureIdempotentPayment(existingPayment, invoiceId, input, amount);
      }

      if (invoice.status !== "OPEN" && invoice.status !== "PARTIALLY_PAID") {
        throw new AppError("Payments are not allowed for this invoice", 409);
      }
      if (amount.gt(decimal(invoice.amountDue))) {
        throw new AppError("Payment exceeds amount due", 409);
      }

      let payment: Awaited<ReturnType<typeof billingRepository.createPayment>>;
      try {
        payment = await billingRepository.createPayment(tx, {
          invoiceId: invoice.id,
          amount,
          method: input.method,
          status: "COMPLETED",
          paidAt: new Date(),
          recordedById: actor.id,
          reference: input.reference ?? null,
          idempotencyKey: input.idempotencyKey,
        });
      } catch (error) {
        if (!isUniqueConstraintError(error)) throw error;
        const duplicate = await billingRepository.findPaymentByIdempotencyKeyForUpdate(
          tx,
          input.idempotencyKey
        );
        if (!duplicate) throw error;
        return ensureIdempotentPayment(duplicate, invoiceId, input, amount);
      }

      const amountPaid = money(decimal(invoice.amountPaid).add(amount));
      const amountDue = money(decimal(invoice.totalAmount).sub(amountPaid));
      const status = amountDue.eq(ZERO) ? "PAID" : "PARTIALLY_PAID";

      await billingRepository.updateInvoice(tx, invoice.id, {
        amountPaid,
        amountDue,
        status,
        changeAmount: ZERO,
      });

      if (status === "PAID") await settleOrder(tx, invoice.orderId);

      return payment;
    });
  },

  async voidInvoice(actor: BillingActor, invoiceId: string, input: VoidInvoiceInput) {
    ensureVoidAccess(actor);

    return withLockedInvoice(invoiceId, async (tx, invoice) => {
      if (invoice.status !== "OPEN") {
        throw new AppError("Only OPEN invoices can be voided", 409);
      }

      return presentInvoice(await billingRepository.updateInvoice(tx, invoice.id, {
        status: "VOID",
        voidedById: actor.id,
        voidedAt: new Date(),
        voidReason: input.reason,
      }));
    });
  },
};
