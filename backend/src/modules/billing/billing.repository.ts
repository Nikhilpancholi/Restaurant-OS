import type { Prisma } from "../../generated/prisma/client";
import { prisma } from "../../config/prisma";

type DbClient = Prisma.TransactionClient | typeof prisma;

const paymentSelect = {
  id: true,
  invoiceId: true,
  amount: true,
  method: true,
  status: true,
  paidAt: true,
  recordedById: true,
  reference: true,
  createdAt: true,
} satisfies Prisma.PaymentSelect;

const invoiceSelect = {
  id: true,
  orderId: true,
  discountId: true,
  taxId: true,
  invoiceNumber: true,
  status: true,
  subtotal: true,
  taxAmount: true,
  discountAmount: true,
  totalAmount: true,
  amountPaid: true,
  amountDue: true,
  changeAmount: true,
  discountReason: true,
  taxRate: true,
  replacesInvoiceId: true,
  replacementInvoice: { select: { id: true } },
  createdById: true,
  voidedById: true,
  voidedAt: true,
  voidReason: true,
  createdAt: true,
  updatedAt: true,
  items: {
    select: {
      id: true,
      orderItemId: true,
      variantId: true,
      itemName: true,
      variantName: true,
      quantity: true,
      unitPrice: true,
      modifierAmount: true,
      lineSubtotal: true,
    },
  },
  payments: {
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      amount: true,
      method: true,
      status: true,
      paidAt: true,
      recordedById: true,
      reference: true,
      createdAt: true,
    },
  },
} satisfies Prisma.InvoiceSelect;

export type InvoiceRecord = Prisma.InvoiceGetPayload<{ select: typeof invoiceSelect }>;

export const billingRepository = {
  listInvoices(
    client: DbClient,
    args: { where: Prisma.InvoiceWhereInput; skip: number; take: number }
  ) {
    return client.invoice.findMany({
      where: args.where,
      skip: args.skip,
      take: args.take,
      orderBy: { createdAt: "desc" },
      select: invoiceSelect,
    });
  },

  countInvoices(client: DbClient, where: Prisma.InvoiceWhereInput) {
    return client.invoice.count({ where });
  },

  async lockOrderById(client: DbClient, orderId: string) {
    await client.$queryRaw<{ id: string }[]>`SELECT id FROM \`order\` WHERE id = ${orderId} FOR UPDATE`;
  },

  findInvoiceOrderId(client: typeof prisma, invoiceId: string) {
    return client.invoice.findUnique({ where: { id: invoiceId }, select: { orderId: true } });
  },

  async lockInvoiceById(client: Prisma.TransactionClient, invoiceId: string) {
    const [row] = await client.$queryRaw<{ orderId: string }[]>`
      SELECT orderId FROM invoice WHERE id = ${invoiceId} FOR UPDATE
    `;
    return row;
  },

  lockDiningTableById(client: DbClient, tableId: string) {
    return client.$queryRaw<{ id: string; status: string; deletedAt: Date | null }[]>`
      SELECT id, status, deletedAt FROM diningtable WHERE id = ${tableId} FOR UPDATE
    `;
  },

  findOrderWithItems(client: DbClient, orderId: string) {
    return client.order.findUnique({
      where: { id: orderId, deletedAt: null },
      include: {
        table: { select: { id: true, status: true, deletedAt: true } },
        items: {
          include: {
            variant: {
              include: {
                menuItem: { select: { id: true, name: true } },
              },
            },
            modifiers: {
              select: { priceAdjustment: true },
            },
          },
        },
      },
    });
  },

  findInitialInvoiceDuplicate(client: DbClient, orderId: string) {
    return client.invoice.findFirst({
      where: { orderId },
      select: { id: true },
    });
  },

  findCurrentInvoiceByOrderId(client: DbClient, orderId: string) {
    return client.invoice.findFirst({
      where: { orderId, status: { not: "VOID" } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: invoiceSelect,
    });
  },

  findLatestUnreplacedVoidedInvoiceByOrderId(client: DbClient, orderId: string) {
    return client.invoice.findFirst({
      where: {
        orderId,
        status: "VOID",
        replacementInvoice: { is: null },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: invoiceSelect,
    });
  },

  findHistoricalInvoiceById(client: DbClient, invoiceId: string) {
    return client.invoice.findUnique({ where: { id: invoiceId }, select: invoiceSelect });
  },

  findReplacementInvoiceByPredecessorId(client: DbClient, predecessorId: string) {
    return client.invoice.findUnique({
      where: { replacesInvoiceId: predecessorId },
      select: { id: true, orderId: true },
    });
  },

  listActiveDiscounts(client: DbClient) {
    return client.discount.findMany({
      where: { deletedAt: null, isActive: true },
      select: { id: true, name: true, type: true, value: true, validFrom: true, validTo: true },
      orderBy: [{ name: "asc" }, { id: "asc" }],
    });
  },

  findActiveDiscount(client: DbClient, discountId: string) {
    return client.discount.findUnique({ where: { id: discountId, deletedAt: null, isActive: true } });
  },

  findActiveTaxes(client: DbClient) {
    return client.tax.findMany({ where: { isActive: true, deletedAt: null } });
  },

  createInvoice(client: DbClient, data: Prisma.InvoiceUncheckedCreateInput) {
    return client.invoice.create({ data, select: invoiceSelect });
  },

  createInvoiceItems(client: DbClient, data: Prisma.InvoiceItemUncheckedCreateInput[]) {
    return client.invoiceItem.createMany({ data });
  },

  createInvoiceReissuedAudit(client: DbClient, data: Prisma.AuditLogUncheckedCreateInput) {
    return client.auditLog.create({ data });
  },

  updateInvoice(client: DbClient, invoiceId: string, data: Prisma.InvoiceUncheckedUpdateInput) {
    return client.invoice.update({ where: { id: invoiceId }, data, select: invoiceSelect });
  },

  findPaymentByIdempotencyKey(client: DbClient, key: string) {
    return client.payment.findUnique({
      where: { idempotencyKey: key },
      select: paymentSelect,
    });
  },

  async findPaymentByIdempotencyKeyForUpdate(client: DbClient, key: string) {
    const payments = await client.$queryRaw<{
      id: string;
      invoiceId: string;
      amount: Prisma.Decimal;
      method: "CASH" | "CARD" | "UPI" | "WALLET";
      reference: string | null;
    }[]>`
      SELECT id, invoiceId, amount, method, reference
      FROM payment
      WHERE idempotencyKey = ${key}
      FOR UPDATE
    `;
    return payments[0] ?? null;
  },

  createPayment(client: DbClient, data: Prisma.PaymentUncheckedCreateInput) {
    return client.payment.create({ data, select: paymentSelect });
  },

  updateOrderStatus(client: DbClient, orderId: string, status: "PAID") {
    return client.order.update({ where: { id: orderId }, data: { status } });
  },

  updateTableStatus(client: DbClient, tableId: string, status: "AVAILABLE") {
    return client.diningTable.update({ where: { id: tableId }, data: { status } });
  },

  async findActiveOrderOnTableForUpdate(client: DbClient, tableId: string, excludeOrderId: string) {
    const activeOrders = await client.$queryRaw<{ id: string }[]>`
      SELECT id
      FROM \`order\`
      WHERE tableId = ${tableId}
        AND deletedAt IS NULL
        AND status NOT IN ('PAID', 'CANCELLED')
        AND id <> ${excludeOrderId}
      LIMIT 1
      FOR UPDATE
    `;
    return activeOrders[0] ?? null;
  },

  findPaymentsByInvoiceId(client: DbClient, invoiceId: string) {
    return client.payment.findMany({
      where: { invoiceId },
      orderBy: { createdAt: "asc" },
      select: paymentSelect,
    });
  },
};
