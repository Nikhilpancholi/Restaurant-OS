import crypto from "node:crypto";

import { Prisma } from "../../generated/prisma/client";

import { prisma } from "../../config/prisma";
import { AppError } from "../../shared/errors/AppError";
import { billingRepository } from "./billing.repository";
import type {
  BillingActor,
  CreateInvoiceInput,
  ListInvoicesFilters,
  RecordPaymentInput,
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
  invoice: Awaited<ReturnType<typeof billingRepository.findInvoiceById>>
) => {
  if (!invoice) throw new AppError("Invoice not found", 404);
  return invoice;
};

const presentInvoice = <T extends NonNullable<Awaited<
  ReturnType<typeof billingRepository.findInvoiceById>
>>>(invoice: T) => ({
  ...invoice,
  taxableAmount: money(decimal(invoice.subtotal).sub(decimal(invoice.discountAmount))),
  items: invoice.items.map((item) => ({
    ...item,
    lineTotal: item.lineSubtotal,
  })),
});

const calculateDiscount = (
  subtotal: Prisma.Decimal,
  discount: NonNullable<Awaited<ReturnType<typeof billingRepository.findActiveDiscount>>>,
) => {
  const now = new Date();
  if (discount.validFrom && discount.validFrom > now) {
    throw new AppError("Discount is not yet valid", 409);
  }
  if (discount.validTo && discount.validTo < now) {
    throw new AppError("Discount has expired", 409);
  }

  const value = decimal(discount.value);
  if (discount.type === "PERCENTAGE" && (value.lt(ZERO) || value.gt(100))) {
    throw new AppError("Invalid percentage discount", 409);
  }
  if (discount.type === "FLAT" && value.lt(ZERO)) {
    throw new AppError("Invalid flat discount", 409);
  }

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

  const activeTaxes = await billingRepository.findActiveTaxes(tx);
  if (activeTaxes.length > 1) {
    throw new AppError("Multiple active tax records create a configuration conflict", 409);
  }
  if (activeTaxes.length === 1) {
    taxId = activeTaxes[0].id;
    taxRate = decimal(activeTaxes[0].rate);
    if (taxRate.lt(ZERO) || taxRate.gt(100)) {
      throw new AppError("The active tax rate must be between 0 and 100", 409);
    }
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

export const billingService = {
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
      ensureActiveInvoice(await billingRepository.findInvoiceById(prisma, invoiceId))
    );
  },

  async getInvoiceByOrderId(actor: BillingActor, orderId: string) {
    ensureReadAccess(actor);
    return presentInvoice(
      ensureActiveInvoice(await billingRepository.findInvoiceByOrderId(prisma, orderId))
    );
  },

  async getPaymentHistory(actor: BillingActor, invoiceId: string) {
    ensureReadAccess(actor);
    ensureActiveInvoice(await billingRepository.findInvoiceById(prisma, invoiceId));
    return billingRepository.findPaymentsByInvoiceId(prisma, invoiceId);
  },

  async getInvoiceSummary(actor: BillingActor, invoiceId: string) {
    ensureReadAccess(actor);
    const invoice = ensureActiveInvoice(
      await billingRepository.findInvoiceById(prisma, invoiceId)
    );
    return {
      invoiceId: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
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

      const existing = await billingRepository.findInvoiceByOrderId(tx, input.orderId);
      if (existing) throw new AppError("Invoice already exists for this order", 409);

      let subtotal = ZERO;
      const itemData = order.items.map((item) => {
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
      subtotal = money(subtotal);

      const totals = await calculateTotals(
        subtotal,
        input.discountId,
        input.discountReason,
        tx
      );
      const amountDue = totals.total;

      let invoice: Awaited<ReturnType<typeof billingRepository.createInvoice>> | undefined;
      for (let attempt = 0; attempt < 5 && !invoice; attempt += 1) {
        try {
          invoice = await billingRepository.createInvoice(tx, {
            orderId: order.id,
            discountId: totals.discountId,
            taxId: totals.taxId,
            invoiceNumber: generateInvoiceNumber(),
            status: "OPEN",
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
          if (await billingRepository.findInvoiceByOrderId(tx, order.id)) {
            throw new AppError("Invoice already exists for this order", 409);
          }
        }
      }
      if (!invoice) {
        throw new AppError("Could not allocate a unique invoice number", 503);
      }

      await billingRepository.createInvoiceItems(tx, itemData.map((item) => ({
        ...item,
        invoiceId: invoice.id,
      })));
      return ensureActiveInvoice(await billingRepository.findInvoiceById(tx, invoice.id));
    });
    return presentInvoice(invoice);
  },

  async updateInvoice(actor: BillingActor, invoiceId: string, input: UpdateInvoiceInput) {
    ensureBillingAccess(actor);
    if (input.discountId !== undefined || input.discountReason !== undefined) {
      ensureDiscountAccess(actor);
    }

    return prisma.$transaction(async (tx) => {
      await billingRepository.lockInvoiceById(tx, invoiceId);
      const invoice = ensureActiveInvoice(await billingRepository.findInvoiceById(tx, invoiceId));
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
        tx
      );

      return presentInvoice(await billingRepository.updateInvoice(tx, invoice.id, {
        discountId: totals.discountId,
        taxId: totals.taxId,
        taxAmount: totals.taxAmount,
        discountAmount: totals.discountAmount,
        totalAmount: totals.total,
        amountDue: totals.total,
        taxRate: totals.taxRate,
        discountReason: totals.discountReason,
      }));
    });
  },

  async recordPayment(actor: BillingActor, invoiceId: string, input: RecordPaymentInput) {
    ensureBillingAccess(actor);
    const amount = money(input.amount);
    if (amount.lte(ZERO)) throw new AppError("Amount must be greater than 0", 400);

    return prisma.$transaction(async (tx) => {
      await billingRepository.lockInvoiceById(tx, invoiceId);
      const existingPayment = await billingRepository.findPaymentByIdempotencyKey(tx, input.idempotencyKey);
      if (existingPayment) {
        return ensureIdempotentPayment(existingPayment, invoiceId, input, amount);
      }

      const invoice = ensureActiveInvoice(await billingRepository.findInvoiceById(tx, invoiceId));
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

      if (status === "PAID") {
        await billingRepository.updateOrderStatus(tx, invoice.orderId, "PAID");
        const order = await billingRepository.findOrderWithItems(tx, invoice.orderId);
        if (order?.orderType === "DINE_IN" && order.tableId) {
          const [table] = await billingRepository.lockDiningTableById(tx, order.tableId);
          if (table && table.deletedAt === null && table.status === "OCCUPIED") {
            const activeOrder = await billingRepository.findActiveOrderOnTableForUpdate(
              tx, order.tableId, order.id
            );
            if (!activeOrder) await billingRepository.updateTableStatus(tx, order.tableId, "AVAILABLE");
          }
        }
      }

      return payment;
    });
  },

  async voidInvoice(actor: BillingActor, invoiceId: string, input: VoidInvoiceInput) {
    ensureVoidAccess(actor);

    return prisma.$transaction(async (tx) => {
      await billingRepository.lockInvoiceById(tx, invoiceId);
      const invoice = ensureActiveInvoice(await billingRepository.findInvoiceById(tx, invoiceId));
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
