import bcrypt from "bcrypt";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { Prisma } from "../src/generated/prisma/client";
import app from "../src/app";
import { prisma } from "../src/config/prisma";

const API_PREFIX = "/api/v1";
const unique = () => `${Date.now()}-${Math.random().toString(16).slice(2)}`;

async function resetDatabase() {
  await prisma.$transaction([
    prisma.payment.deleteMany(),
    prisma.invoiceItem.deleteMany(),
    prisma.invoice.deleteMany(),
    prisma.orderItemModifier.deleteMany(),
    prisma.kitchenTicketItem.deleteMany(),
    prisma.kitchenTicket.deleteMany(),
    prisma.orderItem.deleteMany(),
    prisma.order.deleteMany(),
    prisma.refreshToken.deleteMany(),
    prisma.employee.deleteMany(),
    prisma.role.deleteMany(),
    prisma.modifier.deleteMany(),
    prisma.modifierGroup.deleteMany(),
    prisma.menuVariant.deleteMany(),
    prisma.menuItem.deleteMany(),
    prisma.menuCategory.deleteMany(),
    prisma.customer.deleteMany(),
    prisma.diningTable.deleteMany(),
    prisma.discount.deleteMany(),
    prisma.tax.deleteMany(),
  ]);
}

async function ensureRoles() {
  for (const roleName of ["ADMIN", "MANAGER", "CASHIER", "WAITER", "CHEF"] as const) {
    await prisma.role.upsert({
      where: { name: roleName },
      update: {},
      create: { name: roleName, description: `${roleName} access` },
    });
  }
}

async function loginAs(roleName: "ADMIN" | "MANAGER" | "CASHIER" | "WAITER" | "CHEF") {
  const role = await prisma.role.findUniqueOrThrow({ where: { name: roleName } });
  const employee = await prisma.employee.create({
    data: {
      roleId: role.id,
      name: `${roleName} Billing`,
      email: `${roleName.toLowerCase()}.${unique()}@example.com`,
      password: await bcrypt.hash("Password123!", 10),
      isActive: true,
    },
  });
  const response = await request(app).post(`${API_PREFIX}/auth/login`).send({
    email: employee.email,
    password: "Password123!",
  }).expect(200);
  return `Bearer ${response.body.data.accessToken}`;
}

async function createTable(status: "AVAILABLE" | "OCCUPIED" = "OCCUPIED") {
  return prisma.diningTable.create({
    data: {
      tableNumber: unique(),
      capacity: 4,
      status,
    },
  });
}

async function createCompletedOrder(options: {
  orderType?: "DINE_IN" | "TAKEAWAY" | "DELIVERY";
  status?: "COMPLETED" | "PENDING";
  tableId?: string;
  quantity?: number;
  price?: string;
} = {}) {
  const suffix = unique();
  const category = await prisma.menuCategory.create({
    data: { name: `Billing Pizzas ${suffix}`, isActive: true, displayOrder: 1 },
  });
  const menuItem = await prisma.menuItem.create({
    data: { categoryId: category.id, name: "Billing Pizza", isAvailable: true },
  });
  const variant = await prisma.menuVariant.create({
    data: { menuItemId: menuItem.id, name: "Regular", price: "25.00", isDefault: true },
  });
  const waiterRole = await prisma.role.findUniqueOrThrow({ where: { name: "WAITER" } });
  let employee = await prisma.employee.findFirst({ where: { roleId: waiterRole.id } });
  if (!employee) {
    employee = await prisma.employee.create({
      data: {
        roleId: waiterRole.id,
        name: "Billing Test Waiter",
        email: `waiter.${suffix}@example.com`,
        password: await bcrypt.hash("Password123!", 10),
      },
    });
  }

  const orderType = options.orderType ?? "TAKEAWAY";
  const tableId = orderType === "DINE_IN"
    ? options.tableId ?? (await createTable()).id
    : null;
  const quantity = options.quantity ?? 1;
  const price = options.price ?? "25.00";
  return prisma.order.create({
    data: {
      employeeId: employee.id,
      orderType,
      status: options.status ?? "COMPLETED",
      totalAmount: new Prisma.Decimal(price).mul(quantity),
      tableId,
      items: {
        create: [{ variantId: variant.id, quantity, price }],
      },
    },
  });
}

async function createInvoice(token: string, orderId: string) {
  const response = await request(app)
    .post(`${API_PREFIX}/billing`)
    .set("Authorization", token)
    .send({ orderId })
    .expect(201);
  return response.body.data.invoice;
}

function pay(
  token: string,
  invoiceId: string,
  amount: string,
  key: string,
  method: "CASH" | "CARD" | "UPI" | "WALLET" = "CASH",
  reference?: string
) {
  return request(app)
    .post(`${API_PREFIX}/billing/${invoiceId}/payments`)
    .set("Authorization", token)
    .send({ amount, method, idempotencyKey: key, reference });
}

describe("Billing V1 integration", () => {
  beforeAll(async () => {
    await ensureRoles();
  });

  beforeEach(async () => {
    await resetDatabase();
    await ensureRoles();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("only invoices completed orders once and stores immutable item snapshots", async () => {
    const cashier = await loginAs("CASHIER");
    const order = await createCompletedOrder({ quantity: 2, price: "30.00" });

    const simultaneousInvoices = await Promise.all([
      request(app)
        .post(`${API_PREFIX}/billing`)
        .set("Authorization", cashier)
        .send({ orderId: order.id }),
      request(app)
        .post(`${API_PREFIX}/billing`)
        .set("Authorization", cashier)
        .send({ orderId: order.id }),
    ]);
    expect(simultaneousInvoices.map((response) => response.status).sort()).toEqual([201, 409]);
    const invoice = simultaneousInvoices.find((response) => response.status === 201)!.body.data.invoice;
    expect(invoice.status).toBe("OPEN");
    expect(invoice.subtotal).toBe("60");
    expect(invoice.items).toHaveLength(1);
    expect(invoice.items[0]).toMatchObject({
      itemName: "Billing Pizza",
      variantName: "Regular",
      quantity: 2,
      unitPrice: "30",
      lineSubtotal: "60",
      lineTotal: "60",
    });

    await request(app)
      .post(`${API_PREFIX}/billing`)
      .set("Authorization", cashier)
      .send({ orderId: order.id })
      .expect(409);

    const incompleteOrder = await createCompletedOrder({ status: "PENDING" });
    await request(app)
      .post(`${API_PREFIX}/billing`)
      .set("Authorization", cashier)
      .send({ orderId: incompleteOrder.id })
      .expect(409);

    await request(app)
      .get(`${API_PREFIX}/billing/${invoice.id}`)
      .set("Authorization", cashier)
      .expect(200);
    await request(app)
      .get(`${API_PREFIX}/billing/order/${order.id}`)
      .set("Authorization", cashier)
      .expect(200);
    await request(app)
      .get(`${API_PREFIX}/billing/${invoice.id}/summary`)
      .set("Authorization", cashier)
      .expect(200)
      .expect((response) => {
        expect(response.body.data.summary).toMatchObject({
          subtotal: "60",
          discountAmount: "0",
          taxAmount: "0",
          totalAmount: "60",
          paidAmount: "0",
          outstandingAmount: "60",
        });
      });
    await request(app)
      .get(`${API_PREFIX}/billing?status=OPEN&page=1&limit=1`)
      .set("Authorization", cashier)
      .expect(200)
      .expect((response) => {
        expect(response.body.data.pagination).toMatchObject({ page: 1, limit: 1, total: 1 });
      });
  });

  it("calculates percentage and flat discounts with one active tax using decimal amounts", async () => {
    const admin = await loginAs("ADMIN");
    const cashier = await loginAs("CASHIER");
    const tax = await prisma.tax.create({
      data: { name: "GST", rate: "10.00", isActive: true },
    });
    const percentageDiscount = await prisma.discount.create({
      data: { name: "Ten percent", type: "PERCENTAGE", value: "10.00", isActive: true },
    });
    const flatDiscount = await prisma.discount.create({
      data: { name: "Ten off", type: "FLAT", value: "10.00", isActive: true },
    });
    const order = await createCompletedOrder({ quantity: 2, price: "30.00" });

    await request(app)
      .post(`${API_PREFIX}/billing`)
      .set("Authorization", admin)
      .send({ orderId: order.id, discountId: percentageDiscount.id })
      .expect(400);

    await request(app)
      .post(`${API_PREFIX}/billing`)
      .set("Authorization", cashier)
      .send({ orderId: order.id, discountId: percentageDiscount.id, discountReason: "Loyalty" })
      .expect(403);

    const percentageInvoiceResponse = await request(app)
      .post(`${API_PREFIX}/billing`)
      .set("Authorization", admin)
      .send({ orderId: order.id, discountId: percentageDiscount.id, discountReason: "Loyalty" })
      .expect(201);
    expect(percentageInvoiceResponse.body.data.invoice).toMatchObject({
      subtotal: "60",
      discountAmount: "6",
      taxAmount: "5.4",
      totalAmount: "59.4",
    });

    await prisma.tax.update({ where: { id: tax.id }, data: { isActive: false } });
    const secondOrder = await createCompletedOrder({ price: "20.00" });
    const flatInvoiceResponse = await request(app)
      .post(`${API_PREFIX}/billing`)
      .set("Authorization", admin)
      .send({ orderId: secondOrder.id, discountId: flatDiscount.id, discountReason: "Service recovery" })
      .expect(201);
    expect(flatInvoiceResponse.body.data.invoice).toMatchObject({
      subtotal: "20",
      discountAmount: "10",
      taxAmount: "0",
      totalAmount: "10",
    });
  });

  it("rejects multiple active tax rates instead of selecting one", async () => {
    const cashier = await loginAs("CASHIER");
    await prisma.tax.createMany({
      data: [
        { name: "GST A", rate: "5.00", isActive: true },
        { name: "GST B", rate: "10.00", isActive: true },
      ],
    });
    const order = await createCompletedOrder();
    await request(app)
      .post(`${API_PREFIX}/billing`)
      .set("Authorization", cashier)
      .send({ orderId: order.id })
      .expect(409);
  });

  it("supports partial and full payments, rejects invalid amounts and protects status transitions", async () => {
    const cashier = await loginAs("CASHIER");
    const admin = await loginAs("ADMIN");
    const order = await createCompletedOrder();
    const invoice = await createInvoice(cashier, order.id);

    await pay(cashier, invoice.id, "0", "zero-key").expect(400);
    await pay(cashier, invoice.id, "-1", "negative-key").expect(400);
    await request(app)
      .patch(`${API_PREFIX}/orders/${order.id}/status`)
      .set("Authorization", cashier)
      .send({ status: "PAID" })
      .expect(400);
    await pay(cashier, invoice.id, "10.00", "partial-key").expect(201);
    await request(app)
      .post(`${API_PREFIX}/billing/${invoice.id}/void`)
      .set("Authorization", admin)
      .send({ reason: "Too late" })
      .expect(409);
    await pay(cashier, invoice.id, "16.00", "overpay-key").expect(409);
    await pay(cashier, invoice.id, "15.00", "final-key", "UPI").expect(201);

    const paidInvoice = await prisma.invoice.findUniqueOrThrow({ where: { id: invoice.id } });
    expect(paidInvoice.status).toBe("PAID");
    expect(paidInvoice.amountPaid.toString()).toBe("25");
    expect(paidInvoice.amountDue.toString()).toBe("0");
    await expect(
      prisma.order.findUniqueOrThrow({ where: { id: order.id } }).then((row) => row.status)
    ).resolves.toBe("PAID");
    await request(app)
      .get(`${API_PREFIX}/billing/${invoice.id}/payments`)
      .set("Authorization", cashier)
      .expect(200)
      .expect((response) => expect(response.body.data.payments).toHaveLength(2));
    await request(app)
      .post(`${API_PREFIX}/billing/${invoice.id}/void`)
      .set("Authorization", admin)
      .send({ reason: "Already paid" })
      .expect(409);
  });

  it("returns an idempotent result but rejects reused keys with different details", async () => {
    const cashier = await loginAs("CASHIER");
    const order = await createCompletedOrder();
    const invoice = await createInvoice(cashier, order.id);

    const first = await pay(cashier, invoice.id, "10.00", "same-key").expect(201);
    const repeated = await pay(cashier, invoice.id, "10.00", "same-key").expect(201);
    expect(repeated.body.data.payment.id).toBe(first.body.data.payment.id);
    await pay(cashier, invoice.id, "10.00", "same-key", "CARD").expect(409);
    await pay(cashier, invoice.id, "10.00", "same-key", "CASH", "different").expect(409);

    await expect(prisma.payment.count({ where: { invoiceId: invoice.id } })).resolves.toBe(1);
  });

  it("serializes concurrent payments so the invoice balance cannot be exceeded", async () => {
    const cashier = await loginAs("CASHIER");
    const order = await createCompletedOrder();
    const invoice = await createInvoice(cashier, order.id);

    const responses = await Promise.all([
      pay(cashier, invoice.id, "15.00", "concurrent-a"),
      pay(cashier, invoice.id, "15.00", "concurrent-b"),
    ]);
    expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);
    const updatedInvoice = await prisma.invoice.findUniqueOrThrow({ where: { id: invoice.id } });
    expect(updatedInvoice.amountPaid.toString()).toBe("15");
    expect(await prisma.payment.count({ where: { invoiceId: invoice.id } })).toBe(1);
  });

  it("allows only ADMIN or MANAGER to void an open invoice", async () => {
    const cashier = await loginAs("CASHIER");
    const admin = await loginAs("ADMIN");
    const order = await createCompletedOrder();
    const invoice = await createInvoice(cashier, order.id);

    await request(app)
      .post(`${API_PREFIX}/billing/${invoice.id}/void`)
      .set("Authorization", cashier)
      .send({ reason: "Duplicate order" })
      .expect(403);
    await request(app)
      .post(`${API_PREFIX}/billing/${invoice.id}/void`)
      .set("Authorization", admin)
      .send({ reason: "Duplicate order" })
      .expect(200)
      .expect((response) => expect(response.body.data.invoice.status).toBe("VOID"));
    await pay(cashier, invoice.id, "1.00", "voided-payment").expect(409);
  });

  it("denies WAITER and CHEF access to Billing", async () => {
    const waiter = await loginAs("WAITER");
    const chef = await loginAs("CHEF");
    await request(app).get(`${API_PREFIX}/billing`).set("Authorization", waiter).expect(403);
    await request(app).get(`${API_PREFIX}/billing`).set("Authorization", chef).expect(403);
  });

  it("releases a dine-in table only after final payment and keeps it occupied for other active orders", async () => {
    const cashier = await loginAs("CASHIER");
    const table = await createTable();
    const order = await createCompletedOrder({ orderType: "DINE_IN", tableId: table.id });
    const invoice = await createInvoice(cashier, order.id);

    await pay(cashier, invoice.id, "10.00", "table-partial").expect(201);
    await expect(
      prisma.diningTable.findUniqueOrThrow({ where: { id: table.id } }).then((row) => row.status)
    ).resolves.toBe("OCCUPIED");
    await pay(cashier, invoice.id, "15.00", "table-final").expect(201);
    await expect(
      prisma.diningTable.findUniqueOrThrow({ where: { id: table.id } }).then((row) => row.status)
    ).resolves.toBe("AVAILABLE");

    const occupiedTable = await createTable();
    const secondOrder = await createCompletedOrder({
      orderType: "DINE_IN",
      tableId: occupiedTable.id,
    });
    await prisma.order.create({
      data: {
        employeeId: secondOrder.employeeId,
        orderType: "DINE_IN",
        status: "PENDING",
        tableId: occupiedTable.id,
      },
    });
    const secondInvoice = await createInvoice(cashier, secondOrder.id);
    await pay(cashier, secondInvoice.id, "25.00", "table-another-active").expect(201);
    await expect(
      prisma.diningTable.findUniqueOrThrow({ where: { id: occupiedTable.id } }).then((row) => row.status)
    ).resolves.toBe("OCCUPIED");
  });

  it("does not release tables for TAKEAWAY or DELIVERY payments", async () => {
    const cashier = await loginAs("CASHIER");
    const unrelatedTable = await createTable();

    for (const orderType of ["TAKEAWAY", "DELIVERY"] as const) {
      const order = await createCompletedOrder({ orderType });
      const invoice = await createInvoice(cashier, order.id);
      await pay(cashier, invoice.id, "25.00", `non-dine-in-${orderType}`).expect(201);
    }

    await expect(
      prisma.diningTable.findUniqueOrThrow({ where: { id: unrelatedTable.id } }).then((row) => row.status)
    ).resolves.toBe("OCCUPIED");
  });
});
