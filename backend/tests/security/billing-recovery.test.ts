import jwt from "jsonwebtoken";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

import app from "../../src/app";
import { env } from "../../src/config";
import { Prisma } from "../../src/generated/prisma/client";
import { billingService } from "../../src/modules/billing/billing.service";
import type { BillingActor } from "../../src/modules/billing/billing.types";

vi.mock("dotenv", () => ({ default: { config: () => ({}) } }));

const prisma = vi.hoisted(() => {
  process.env.BILLING_INVOICE_REISSUE_ENABLED = "true";
  return {
    $transaction: vi.fn(),
    employee: { findUnique: vi.fn() },
  };
});
const repository = vi.hoisted(() => ({
  findCurrentInvoiceByOrderId: vi.fn(),
  findLatestUnreplacedVoidedInvoiceByOrderId: vi.fn(),
  findHistoricalInvoiceById: vi.fn(),
  findInvoiceOrderId: vi.fn(),
  findReplacementInvoiceByPredecessorId: vi.fn(),
  findInitialInvoiceDuplicate: vi.fn(),
  findOrderWithItems: vi.fn(),
  findActiveDiscount: vi.fn(),
  findActiveTaxes: vi.fn(),
  lockOrderById: vi.fn(),
  lockInvoiceById: vi.fn(),
  createInvoice: vi.fn(),
  createInvoiceItems: vi.fn(),
  createInvoiceReissuedAudit: vi.fn(),
  updateInvoice: vi.fn(),
  updateOrderStatus: vi.fn(),
  lockDiningTableById: vi.fn(),
  findActiveOrderOnTableForUpdate: vi.fn(),
  updateTableStatus: vi.fn(),
}));

vi.mock("../../src/config/prisma", () => ({ prisma }));
vi.mock("../../src/modules/billing/billing.repository", () => ({
  billingRepository: repository,
}));

const tx = {} as Prisma.TransactionClient;
const actor = (name = "ADMIN"): BillingActor => ({
  id: "staff",
  name: "Billing Manager",
  email: "billing@example.invalid",
  phone: null,
  isActive: true,
  role: { id: "role", name, description: null },
});

const order = {
  id: "order",
  status: "COMPLETED",
  orderType: "DINE_IN",
  tableId: "table",
  deletedAt: null,
  items: [{
    id: "order-line",
    price: new Prisma.Decimal("100"),
    quantity: 1,
    variantId: "variant",
    variant: { name: "Regular", menuItem: { name: "Curry" } },
    modifiers: [],
  }],
};

const makeInvoice = (overrides: Record<string, unknown> = {}) => ({
  id: "old-invoice",
  orderId: "order",
  discountId: null,
  taxId: "old-tax",
  invoiceNumber: "INV-OLD",
  status: "VOID",
  subtotal: new Prisma.Decimal("100"),
  taxAmount: new Prisma.Decimal("8.5"),
  discountAmount: new Prisma.Decimal("0"),
  totalAmount: new Prisma.Decimal("108.5"),
  amountPaid: new Prisma.Decimal("0"),
  amountDue: new Prisma.Decimal("108.5"),
  changeAmount: new Prisma.Decimal("0"),
  discountReason: null,
  taxRate: new Prisma.Decimal("8.5"),
  replacesInvoiceId: null,
  replacementInvoice: null,
  createdById: "staff",
  voidedById: "manager",
  voidedAt: new Date("2026-12-30T00:00:00Z"),
  voidReason: "Correction",
  createdAt: new Date("2026-12-29T00:00:00Z"),
  updatedAt: new Date("2026-12-30T00:00:00Z"),
  items: [],
  payments: [],
  ...overrides,
});

let predecessor: ReturnType<typeof makeInvoice>;
let storedInvoice: ReturnType<typeof makeInvoice>;

beforeEach(() => {
  vi.resetAllMocks();
  env.BILLING_INVOICE_REISSUE_ENABLED = true;
  predecessor = makeInvoice();
  storedInvoice = predecessor;
  prisma.$transaction.mockImplementation((run) => run(tx));
  repository.findHistoricalInvoiceById.mockImplementation((_client, id) =>
    Promise.resolve(id === "replacement" ? storedInvoice : predecessor)
  );
  repository.findCurrentInvoiceByOrderId.mockResolvedValue(null);
  repository.findLatestUnreplacedVoidedInvoiceByOrderId.mockImplementation(() =>
    Promise.resolve(predecessor)
  );
  repository.findReplacementInvoiceByPredecessorId.mockResolvedValue(null);
  repository.findInitialInvoiceDuplicate.mockResolvedValue(null);
  repository.findOrderWithItems.mockResolvedValue(order);
  repository.findActiveDiscount.mockResolvedValue(null);
  repository.findActiveTaxes.mockResolvedValue([]);
  repository.lockOrderById.mockImplementation(async () => undefined);
  repository.findInvoiceOrderId.mockResolvedValue({ orderId: order.id });
  repository.lockInvoiceById.mockResolvedValue({ orderId: order.id });
  repository.createInvoice.mockImplementation(async (_client, data) => {
    storedInvoice = makeInvoice({
      ...data,
      id: "replacement",
      items: [],
      payments: [],
    });
    predecessor = makeInvoice({
      ...predecessor,
      replacementInvoice: { id: "replacement" },
    });
    return storedInvoice;
  });
  repository.createInvoiceItems.mockResolvedValue({ count: 1 });
  repository.createInvoiceReissuedAudit.mockResolvedValue({});
  repository.updateInvoice.mockImplementation(async (_client, _id, data) =>
    makeInvoice({ ...storedInvoice, ...data, id: "replacement" })
  );
  repository.updateOrderStatus.mockResolvedValue({ ...order, status: "PAID" });
  repository.lockDiningTableById.mockResolvedValue([{
    id: "table",
    status: "OCCUPIED",
    deletedAt: null,
  }]);
  repository.findActiveOrderOnTableForUpdate.mockResolvedValue(null);
  repository.updateTableStatus.mockResolvedValue({});
});

const uniqueError = (target: string) => new Prisma.PrismaClientKnownRequestError(
  "Unique constraint failed",
  { code: "P2002", clientVersion: "6.19.3", meta: { target } }
);
const expectOrderLockBeforeInvoiceLock = () => {
  expect(repository.findInvoiceOrderId.mock.invocationCallOrder[0])
    .toBeLessThan(prisma.$transaction.mock.invocationCallOrder[0]);
  expect(repository.lockOrderById.mock.invocationCallOrder[0])
    .toBeLessThan(repository.lockInvoiceById.mock.invocationCallOrder[0]);
  expect(repository.lockInvoiceById.mock.invocationCallOrder[0])
    .toBeLessThan(repository.findHistoricalInvoiceById.mock.invocationCallOrder[0]);
};
const reissue = (
  role = "ADMIN",
  fields: Partial<{ discountId: string | null; discountReason: string | null }> = {},
) => billingService.reissueInvoice(actor(role), "old-invoice", {
  recoveryReason: "Approved billing correction",
  ...fields,
});
const postReissue = (role: string, body: Record<string, unknown>) => {
  prisma.employee.findUnique.mockResolvedValueOnce({
    id: "staff",
    name: "Billing Employee",
    email: "billing@example.invalid",
    phone: null,
    isActive: true,
    role: { id: "role", name: role, description: null },
  });
  const token = jwt.sign(
    { employeeId: "staff", role },
    env.JWT_ACCESS_SECRET
  );
  return request(app)
    .post("/api/v1/billing/old-invoice/reissue")
    .set("Authorization", `Bearer ${token}`)
    .send(body);
};
const getInvoiceAs = (role: string, invoiceId: string, suffix = "") => {
  prisma.employee.findUnique.mockResolvedValueOnce({
    id: "staff",
    name: "Billing Employee",
    email: "billing@example.invalid",
    phone: null,
    isActive: true,
    role: { id: "role", name: role, description: null },
  });
  const token = jwt.sign({ employeeId: "staff", role }, env.JWT_ACCESS_SECRET);
  return request(app)
    .get(`/api/v1/billing/${invoiceId}${suffix}`)
    .set("Authorization", `Bearer ${token}`);
};

describe("billing invoice recovery", () => {
  it("aborts if the locked invoice no longer belongs to the resolved order", async () => {
    repository.lockInvoiceById.mockResolvedValueOnce({ orderId: "different" });
    await expect(reissue()).rejects.toMatchObject({ statusCode: 409 });
    expect(repository.findHistoricalInvoiceById).not.toHaveBeenCalled();
    expect(repository.createInvoice).not.toHaveBeenCalled();
  });

  it("reissues an eligible void invoice with a new number, unchanged predecessor, tax snapshot, lineage and audit", async () => {
    repository.findActiveTaxes.mockResolvedValue([{ id: "new-tax", rate: new Prisma.Decimal("20") }]);

    const result = await reissue();

    expect(result).toMatchObject({
      id: "replacement",
      orderId: "order",
      replacesInvoiceId: "old-invoice",
      status: "OPEN",
      taxRate: new Prisma.Decimal("8.5"),
      taxAmount: new Prisma.Decimal("8.5"),
      totalAmount: new Prisma.Decimal("108.5"),
    });
    expect(repository.createInvoice).toHaveBeenCalledWith(tx, expect.objectContaining({
      replacesInvoiceId: "old-invoice",
      taxId: "old-tax",
      taxRate: new Prisma.Decimal("8.5"),
    }));
    expect(repository.findActiveTaxes).not.toHaveBeenCalled();
    expect(repository.createInvoiceItems).toHaveBeenCalledWith(tx, [
      expect.objectContaining({
        invoiceId: "replacement",
        orderItemId: "order-line",
        itemName: "Curry",
        lineSubtotal: new Prisma.Decimal("100"),
      }),
    ]);
    expect(repository.createInvoiceReissuedAudit).toHaveBeenCalledWith(tx, expect.objectContaining({
      employeeId: "staff",
      action: "INVOICE_REISSUED",
      entityType: "INVOICE",
      entityId: "replacement",
      oldValue: expect.objectContaining({ id: "old-invoice", status: "VOID" }),
      newValue: expect.objectContaining({ id: "replacement", taxRate: "8.5" }),
    }));
    expect(repository.updateInvoice).not.toHaveBeenCalled();
    expectOrderLockBeforeInvoiceLock();
  });

  it.each([
    ["non-void predecessor", () => { predecessor = makeInvoice({ status: "OPEN" }); }],
    ["payment activity", () => { predecessor = makeInvoice({ payments: [{ id: "payment" }] }); }],
    ["nonzero paid amount", () => { predecessor = makeInvoice({ amountPaid: new Prisma.Decimal("1") }); }],
    ["existing successor", () => {
      repository.findReplacementInvoiceByPredecessorId.mockResolvedValue({ id: "next", orderId: "order" });
    }],
    ["not the latest unreplaced void", () => {
      repository.findLatestUnreplacedVoidedInvoiceByOrderId.mockResolvedValue(makeInvoice({
        id: "newer-void",
        createdAt: new Date("2026-12-31T00:00:00Z"),
      }));
    }],
    ["cyclic lineage", () => {
      predecessor = makeInvoice({ replacesInvoiceId: "ancestor" });
    }],
    ["cross-order lineage", () => {
      predecessor = makeInvoice({ replacesInvoiceId: "ancestor" });
      repository.findHistoricalInvoiceById.mockImplementation((_client, id) =>
        Promise.resolve(id === "ancestor"
          ? makeInvoice({ id: "ancestor", orderId: "other-order", replacesInvoiceId: null })
          : predecessor)
      );
    }],
    ["non-completed order", () => {
      repository.findOrderWithItems.mockResolvedValue({ ...order, status: "PENDING" });
    }],
    ["existing current invoice", () => {
      repository.findCurrentInvoiceByOrderId.mockResolvedValue(makeInvoice({ id: "current", status: "OPEN" }));
    }],
  ])("rejects an ineligible recovery: %s", async (_label, arrange) => {
    arrange();

    await expect(reissue())
      .rejects.toMatchObject({ statusCode: 409 });
    expect(repository.createInvoice).not.toHaveBeenCalled();
    expect(repository.createInvoiceReissuedAudit).not.toHaveBeenCalled();
  });

  it.each([true, false])("blocks ordinary creation after void with recovery enabled = %s", async enabled => {
    env.BILLING_INVOICE_REISSUE_ENABLED = enabled;
    repository.findInitialInvoiceDuplicate.mockResolvedValue({ id: predecessor.id });
    await expect(billingService.createInvoice(actor("CASHIER"), { orderId: order.id }))
      .rejects.toMatchObject({ statusCode: 409 });
    expect(repository.lockOrderById.mock.invocationCallOrder[0])
      .toBeLessThan(repository.findInitialInvoiceDuplicate.mock.invocationCallOrder[0]);
    expect(repository.findInitialInvoiceDuplicate).toHaveBeenCalledWith(tx, order.id);
    expect(repository.createInvoice).not.toHaveBeenCalled();
  });

  it("restricts reissue to ADMIN and MANAGER before opening a transaction", async () => {
    await expect(reissue("CASHIER"))
      .rejects.toMatchObject({ statusCode: 403 });
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("keeps the endpoint disabled until the server feature flag is enabled", async () => {
    env.BILLING_INVOICE_REISSUE_ENABLED = false;

    await postReissue("MANAGER", { recoveryReason: "Approved correction" })
      .expect(404)
      .expect((response) => expect(response.body.message).toBe("Invoice reissue is not enabled"));
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("preserves replacement tax when its discount is subsequently updated", async () => {
    storedInvoice = makeInvoice({
      id: "replacement",
      status: "OPEN",
      replacesInvoiceId: "old-invoice",
      discountId: null,
      discountReason: null,
      taxRate: new Prisma.Decimal("8.5"),
    });
    repository.findActiveDiscount.mockResolvedValue({
      id: "discount",
      name: "Ten percent",
      type: "PERCENTAGE",
      value: new Prisma.Decimal("10"),
      validFrom: null,
      validTo: null,
    });

    await billingService.updateInvoice(actor("MANAGER"), "replacement", {
      discountId: "discount",
      discountReason: "Service recovery",
    });

    expect(repository.updateInvoice).toHaveBeenCalledWith(tx, "replacement", expect.objectContaining({
      taxId: "old-tax",
      taxRate: new Prisma.Decimal("8.5"),
      taxAmount: new Prisma.Decimal("7.65"),
      discountAmount: new Prisma.Decimal("10"),
      totalAmount: new Prisma.Decimal("97.65"),
    }));
    expect(repository.findActiveTaxes).not.toHaveBeenCalled();
    expectOrderLockBeforeInvoiceLock();
  });

  it("uses the current invoice for order lookup, then the newest unreplaced void invoice as fallback", async () => {
    const current = makeInvoice({ id: "current", status: "OPEN" });
    repository.findCurrentInvoiceByOrderId.mockResolvedValueOnce(current);
    await expect(billingService.getInvoiceByOrderId(actor("CASHIER"), "order"))
      .resolves.toMatchObject({ id: "current" });
    expect(repository.findLatestUnreplacedVoidedInvoiceByOrderId).not.toHaveBeenCalled();

    repository.findCurrentInvoiceByOrderId.mockResolvedValueOnce(null);
    repository.findLatestUnreplacedVoidedInvoiceByOrderId.mockResolvedValueOnce(predecessor);
    await expect(billingService.getInvoiceByOrderId(actor("CASHIER"), "order"))
      .resolves.toMatchObject({ id: "old-invoice", status: "VOID" });
  });

  it("settles a zero-total replacement and releases its dine-in table transactionally", async () => {
    repository.findActiveDiscount.mockResolvedValue({
      id: "full",
      name: "Full",
      type: "PERCENTAGE",
      value: new Prisma.Decimal("100"),
      validFrom: null,
      validTo: null,
    });

    const result = await reissue("ADMIN", {
      discountId: "full",
      discountReason: "Approved correction",
    });

    expect(result).toMatchObject({ status: "PAID", totalAmount: new Prisma.Decimal("0") });
    expect(repository.updateOrderStatus).toHaveBeenCalledWith(tx, "order", "PAID");
    expect(repository.updateTableStatus).toHaveBeenCalledWith(tx, "table", "AVAILABLE");
    expect(repository.createInvoiceReissuedAudit).toHaveBeenCalledOnce();
  });

  it("retries a collision on the verified invoice-number unique index", async () => {
    repository.createInvoice
      .mockRejectedValueOnce(uniqueError("invoice_invoiceNumber_key"))
      .mockImplementationOnce(async (_client, data) => {
        storedInvoice = makeInvoice({ ...data, id: "replacement", items: [], payments: [] });
        return storedInvoice;
      });

    await reissue();
    expect(repository.createInvoice).toHaveBeenCalledTimes(2);
  });

  it("does not retry unrelated invoice unique constraints during ordinary creation", async () => {
    const error = uniqueError("invoice_nonVoidOrderId_key");
    repository.createInvoice.mockRejectedValueOnce(error);

    await expect(billingService.createInvoice(actor("CASHIER"), { orderId: "order" }))
      .rejects.toMatchObject({ statusCode: 409, message: "Invoice already exists for this order" });
    expect(repository.createInvoice).toHaveBeenCalledOnce();
  });

  it("does not retry the verified replacement-lineage unique index", async () => {
    const error = uniqueError("invoice_replacesInvoiceId_key");
    repository.createInvoice.mockRejectedValueOnce(error);

    await expect(reissue())
      .rejects.toMatchObject({ statusCode: 409, message: "Invoice has already been reissued" });
    expect(repository.createInvoice).toHaveBeenCalledOnce();
  });

  it.each(["ADMIN", "MANAGER"])("returns replacement lineage for %s through the public API", async (role) => {
    predecessor = makeInvoice({ discountId: "old", discountReason: "Original", discountAmount: new Prisma.Decimal(10) });
    const response = await postReissue(role, {
      recoveryReason: "  Corrected billing entry  ",
    }).expect(201);

    expect(response.body).toMatchObject({
      success: true,
      message: "Invoice reissued successfully",
      data: {
        invoice: {
          id: "replacement",
          replacesInvoiceId: "old-invoice",
          replacementInvoiceId: null,
          discountId: null,
          discountReason: null,
          discountAmount: "0",
          totalAmount: "108.5",
        },
      },
    });
    expect(repository.findActiveDiscount).not.toHaveBeenCalled();
    expect(repository.createInvoiceReissuedAudit.mock.calls[0][1].newValue)
      .toMatchObject({ recoveryReason: "Corrected billing entry" });

    await getInvoiceAs(role, "old-invoice")
      .expect(200)
      .expect((oldInvoice) => {
        expect(oldInvoice.body.data.invoice).toMatchObject({
          replacesInvoiceId: null,
          replacementInvoiceId: "replacement",
        });
      });
    await getInvoiceAs(role, "old-invoice", "/summary")
      .expect(200)
      .expect((summary) => {
        expect(summary.body.data.summary).toMatchObject({
          replacesInvoiceId: null,
          replacementInvoiceId: "replacement",
        });
      });
  });

  it("requires authentication on the public reissue endpoint", async () => {
    await request(app)
      .post("/api/v1/billing/old-invoice/reissue")
      .send({ recoveryReason: "Approved correction" })
      .expect(401);
    expect(prisma.employee.findUnique).not.toHaveBeenCalled();
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it.each(["CASHIER", "WAITER", "CHEF"])("rejects %s at the public reissue endpoint", async (role) => {
    await postReissue(role, { recoveryReason: "Approved correction" }).expect(403);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("validates the recovery reason, discount pairing, and strict body fields at the API boundary", async () => {
    const invalidBodies = [
      {},
      { recoveryReason: "   " },
      { recoveryReason: "x".repeat(192) },
      { recoveryReason: "Valid", discountId: "discount-without-reason" },
      { recoveryReason: "Valid", discountReason: "Reason without discount" },
      { recoveryReason: "Valid", amount: "1.00" },
      { recoveryReason: "Valid", taxRate: "5" },
      { recoveryReason: "Valid", orderId: "client-order" },
    ];

    for (const body of invalidBodies) {
      await postReissue("MANAGER", body).expect(400);
    }
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("maps recovery conflicts and unexpected failures through the Billing error handler", async () => {
    predecessor = makeInvoice({ status: "OPEN" });
    await postReissue("MANAGER", { recoveryReason: "Approved correction" })
      .expect(409)
      .expect((response) => expect(response.body.message).toBe("Only voided invoices can be reissued"));

    repository.findHistoricalInvoiceById.mockRejectedValueOnce(new Error("private database detail"));
    await postReissue("MANAGER", { recoveryReason: "Approved correction" })
      .expect(500)
      .expect((response) => {
        expect(response.body.message).toBe("Internal server error");
        expect(JSON.stringify(response.body)).not.toContain("private database detail");
      });
  });
});
