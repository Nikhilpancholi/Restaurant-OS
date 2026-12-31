import jwt from "jsonwebtoken";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

import app from "../../src/app";
import { Prisma } from "../../src/generated/prisma/client";

vi.mock("dotenv", () => ({ default: { config: () => ({}) } }));
const prisma = vi.hoisted(() => ({
  employee: { findUnique: vi.fn() },
  invoice: { findUnique: vi.fn() },
  $transaction: vi.fn(),
}));
vi.mock("../../src/config/prisma", () => ({ prisma }));

// Only the transaction callback receives the write methods.
const tx = {
  $queryRaw: vi.fn(),
  order: { findUnique: vi.fn(), update: vi.fn() },
  invoice: { findFirst: vi.fn(), findUnique: vi.fn(), create: vi.fn(), update: vi.fn() },
  invoiceItem: { createMany: vi.fn() },
  discount: { findUnique: vi.fn() },
  tax: { findMany: vi.fn() },
  payment: { create: vi.fn(), findUnique: vi.fn() },
  diningTable: { update: vi.fn() },
};

const base = "/api/v1/billing";
const token = "Bearer " + jwt.sign({ employeeId: "staff", role: "MANAGER" }, process.env.JWT_ACCESS_SECRET!);
const decimal = (value: string) => new Prisma.Decimal(value);
const discount = { discountId: "full", discountReason: "Promotion" };
const table = { id: "t", status: "OCCUPIED", deletedAt: null };
const order = {
  id: "o", status: "COMPLETED", orderType: "DINE_IN", tableId: "t", deletedAt: null,
  items: [{ id: "line", price: decimal("10"), quantity: 1, modifiers: [],
    variantId: "v", variant: { name: "Small", menuItem: { name: "Soup" } } }],
};
const open = {
  id: "i", orderId: "o", status: "OPEN", subtotal: decimal("10"), totalAmount: decimal("10"),
  amountPaid: decimal("0"), amountDue: decimal("10"), changeAmount: decimal("0"),
  discountAmount: decimal("0"), replacesInvoiceId: null, replacementInvoice: null,
  payments: [], items: [],
};
const create = (body = {}) => request(app).post(base).set("Authorization", token)
  .send({ orderId: "o", ...body });
const edit = () => request(app).patch(base + "/i").set("Authorization", token).send(discount);
const pay = (amount: string) => request(app).post(base + "/i/payments").set("Authorization", token)
  .send({ amount, method: "CASH", idempotencyKey: "attempt" });

beforeEach(() => {
  vi.resetAllMocks();
  prisma.employee.findUnique.mockResolvedValue({ id: "staff", role: { name: "MANAGER" }, isActive: true });
  prisma.$transaction.mockImplementation((run) => run(tx));
  prisma.invoice.findUnique.mockResolvedValue({ orderId: order.id });
  tx.$queryRaw.mockImplementation((sql: TemplateStringsArray) => {
    if (sql.join("").includes("FROM invoice")) return [{ orderId: order.id }];
    if (sql.join("").includes("FROM diningtable")) return [table];
    return [];
  });
  tx.order.findUnique.mockResolvedValue(order);
  tx.order.update.mockImplementation(({ data }) => ({ ...order, ...data }));
  tx.invoice.findFirst.mockResolvedValue(null);
  tx.invoice.findUnique.mockResolvedValue(open);
  tx.invoice.create.mockImplementation(({ data }) => {
    const saved = { ...open, ...data };
    tx.invoice.findUnique.mockResolvedValue(saved);
    return saved;
  });
  tx.invoice.update.mockImplementation(({ data }) => ({ ...open, ...data }));
  tx.tax.findMany.mockResolvedValue([]);
  tx.discount.findUnique.mockResolvedValue({ id: "full", type: "PERCENTAGE", value: decimal("100") });
  tx.payment.create.mockImplementation(({ data }) => ({ id: "p", ...data }));
});

function expectSettled(invoice: unknown, lockedInvoiceMutation = false) {
  expect(invoice).toMatchObject({
    status: "PAID", totalAmount: "0", amountPaid: "0", amountDue: "0", changeAmount: "0", payments: [],
  });
  expect(tx.payment.create).not.toHaveBeenCalled();
  expect(tx.order.update).toHaveBeenCalledWith({ where: { id: "o" }, data: { status: "PAID" } });
  expect(tx.diningTable.update).toHaveBeenCalledWith({ where: { id: "t" }, data: { status: "AVAILABLE" } });
  expect(prisma.$transaction).toHaveBeenCalledTimes(1);
  const locks = tx.$queryRaw.mock.calls.map(([sql]) => sql.join(""));
  const tableLockIndex = lockedInvoiceMutation ? 2 : 1;
  const activeOrdersLockIndex = tableLockIndex + 1;
  if (lockedInvoiceMutation) {
    expect(locks[0]).toMatch(/FROM `order`.*FOR UPDATE/s);
    expect(locks[1]).toMatch(/FROM invoice.*FOR UPDATE/s);
  }
  expect(locks[tableLockIndex]).toMatch(/FROM diningtable.*FOR UPDATE/s);
  expect(locks[activeOrdersLockIndex]).toMatch(/deletedAt IS NULL.*NOT IN \('PAID', 'CANCELLED'\).*FOR UPDATE/s);
  expect(tx.$queryRaw.mock.calls[activeOrdersLockIndex].slice(1)).toEqual(["t", "o"]);
}

describe("zero-total settlement", () => {
  it("settles a free item at creation and retains the invoice snapshots", async () => {
    tx.order.findUnique.mockResolvedValue({ ...order, items: [{ ...order.items[0], price: decimal("0") }] });
    const { body } = await create().expect(201);
    expectSettled(body.data.invoice);
    expect(body.data.invoice.createdById).toBe("staff");
    expect(tx.invoiceItem.createMany).toHaveBeenCalledWith({
      data: [expect.objectContaining({ invoiceId: "i", orderItemId: "line" })],
    });
  });

  it("settles a fully discounted order with configured tax", async () => {
    tx.tax.findMany.mockResolvedValue([{ id: "tax", rate: decimal("8.5") }]);
    const { body } = await create(discount).expect(201);
    expectSettled(body.data.invoice);
    expect(body.data.invoice).toMatchObject({ ...discount, discountAmount: "10", taxAmount: "0" });
  });

  it("settles an OPEN invoice on an exact flat discount under the invoice lock", async () => {
    tx.discount.findUnique.mockResolvedValue({ id: "full", type: "FLAT", value: decimal("10") });
    const { body } = await edit().expect(200);
    expectSettled(body.data.invoice, true);
    expect(tx.$queryRaw.mock.calls[1][0].join("")).toMatch(/FROM invoice.*FOR UPDATE/);
  });

  it.each(["TAKEAWAY", "DELIVERY"])("skips table locks for %s", async (orderType) => {
    tx.order.update.mockResolvedValue({ ...order, orderType, tableId: null, status: "PAID" });
    await edit().expect(200);
    expect(tx.order.update).toHaveBeenCalledOnce();
    expect(tx.$queryRaw).toHaveBeenCalledTimes(2);
    expect(tx.$queryRaw.mock.calls[0][0].join("")).toMatch(/FROM `order`.*FOR UPDATE/s);
    expect(tx.$queryRaw.mock.calls[1][0].join("")).toMatch(/FROM invoice.*FOR UPDATE/s);
    expect(tx.diningTable.update).not.toHaveBeenCalled();
  });

  it.each([
    { tableRow: table, others: [{ id: "other" }] },
    { tableRow: { ...table, deletedAt: new Date() }, others: [] },
    { tableRow: { ...table, status: "RESERVED" }, others: [] },
    { tableRow: null, others: [] },
  ])("keeps an ineligible table unchanged ($tableRow.status, $others)", async ({ tableRow, others }) => {
    tx.$queryRaw.mockResolvedValueOnce([]).mockResolvedValueOnce(tableRow ? [tableRow] : [])
      .mockResolvedValueOnce(others);
    const { body } = await create(discount).expect(201);
    expect(body.data.invoice.status).toBe("PAID");
    expect(tx.order.update).toHaveBeenCalledOnce();
    expect(tx.diningTable.update).not.toHaveBeenCalled();
  });

  it("propagates a release failure out of the transaction", async () => {
    tx.diningTable.update.mockRejectedValue(new Error("release failed"));
    await edit().expect(500);
    await expect(prisma.$transaction.mock.results[0].value).rejects.toThrow("release failed");
  });

  it.each(["PAID", "PARTIALLY_PAID", "VOID"])("does not edit %s", async (status) => {
    tx.invoice.findUnique.mockResolvedValue({ ...open, status });
    await edit().expect(409);
    expect(tx.invoice.update).not.toHaveBeenCalled();
    expect(tx.order.update).not.toHaveBeenCalled();
  });

  it.each([{ payments: [{ id: "p" }] }, { amountPaid: decimal("1") }])(
    "rejects inconsistent OPEN invoices with prior payment activity", async (fields) => {
      tx.invoice.findUnique.mockResolvedValue({ ...open, ...fields });
      await edit().expect(409);
      expect(tx.invoice.update).not.toHaveBeenCalled();
      expect(tx.order.update).not.toHaveBeenCalled();
    }
  );

  it("keeps discount authorization on both paths", async () => {
    prisma.employee.findUnique.mockResolvedValue({ id: "staff", role: { name: "CASHIER" }, isActive: true });
    await create(discount).expect(403);
    await edit().expect(403);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("rejects zero payments and further payments or voids on settled invoices", async () => {
    await create(discount).expect(201);
    await pay("0").expect(400);
    await pay("1").expect(409);
    await request(app).post(base + "/i/void").set("Authorization", token).send({ reason: "Test" }).expect(409);
    expect(tx.payment.create).not.toHaveBeenCalled();
  });
});

describe("positive balances", () => {
  it("keeps one cent outstanding on creation and edit", async () => {
    tx.discount.findUnique.mockResolvedValue({ id: "full", type: "FLAT", value: decimal("9.99") });
    const created = await create(discount).expect(201);
    const updated = await edit().expect(200);
    for (const result of [created, updated]) {
      expect(result.body.data.invoice).toMatchObject({ status: "OPEN", amountDue: "0.01" });
    }
    expect(tx.order.update).not.toHaveBeenCalled();
    expect(tx.diningTable.update).not.toHaveBeenCalled();
  });

  it.each([["4", "PARTIALLY_PAID", 0], ["10", "PAID", 1]] as const)(
    "records a real payment of %s as %s", async (amount, status, releases) => {
      await pay(amount).expect(201);
      expect(tx.payment.create).toHaveBeenCalledOnce();
      expect(tx.invoice.update.mock.calls[0][0].data.status).toBe(status);
      expect(tx.order.update).toHaveBeenCalledTimes(releases);
      expect(tx.diningTable.update).toHaveBeenCalledTimes(releases);
    }
  );
});
