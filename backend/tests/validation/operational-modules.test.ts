import express, { type NextFunction, type Request, type Response } from "express";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  menuListItems: vi.fn(),
  menuCreateVariant: vi.fn(),
  orderList: vi.fn(),
  orderCreate: vi.fn(),
  orderStatus: vi.fn(),
  kitchenList: vi.fn(),
  kitchenStatus: vi.fn(),
  inventoryListIngredients: vi.fn(),
  inventoryListStock: vi.fn(),
  inventoryMutate: vi.fn(),
  billingList: vi.fn(),
  billingCreate: vi.fn(),
  billingPayment: vi.fn(),
}));

vi.mock("../../src/modules/menu/menu.service", () => ({
  menuService: {
    listMenuItems: mocks.menuListItems,
    createMenuVariant: mocks.menuCreateVariant,
  },
}));
vi.mock("../../src/modules/order/order.service", () => ({
  orderService: {
    listOrders: mocks.orderList,
    createOrder: mocks.orderCreate,
    updateOrderStatus: mocks.orderStatus,
  },
}));
vi.mock("../../src/modules/kitchen/kitchen.service", () => ({
  kitchenService: {
    listTickets: mocks.kitchenList,
    updateTicketStatus: mocks.kitchenStatus,
  },
}));
vi.mock("../../src/modules/inventory/inventory.service", () => ({
  inventoryService: {
    listIngredients: mocks.inventoryListIngredients,
    listStock: mocks.inventoryListStock,
    mutateStock: mocks.inventoryMutate,
  },
}));
vi.mock("../../src/modules/billing/billing.service", () => ({
  billingService: {
    listInvoices: mocks.billingList,
    createInvoice: mocks.billingCreate,
    recordPayment: mocks.billingPayment,
  },
}));

import { validate } from "../../src/middlewares/validate.middleware";
import { errorHandler } from "../../src/middlewares/error.middleware";
import { listMenuItems, createMenuVariant } from "../../src/modules/menu/menu.controller";
import { listMenuItemsSchema, createMenuVariantSchema } from "../../src/modules/menu/menu.validation";
import { listOrders, createOrder, updateOrderStatus } from "../../src/modules/order/order.controller";
import { listOrdersSchema, createOrderSchema, updateOrderStatusSchema } from "../../src/modules/order/order.validation";
import { listKitchenTickets, updateKitchenTicketStatus } from "../../src/modules/kitchen/kitchen.controller";
import { listKitchenTicketsSchema, updateKitchenTicketStatusSchema } from "../../src/modules/kitchen/kitchen.validation";
import { listIngredients, adjustStock } from "../../src/modules/inventory/inventory.controller";
import { ingredientListSchema, stockMutationSchema } from "../../src/modules/inventory/inventory.validation";
import { listInvoices, createInvoice, recordPayment } from "../../src/modules/billing/billing.controller";
import { invoiceListSchema, createInvoiceSchema, recordPaymentSchema } from "../../src/modules/billing/billing.validation";

const actor = {
  id: "employee-1",
  name: "Test",
  email: "test@example.com",
  phone: null,
  isActive: true,
  role: { id: "role-1", name: "ADMIN", description: null },
};

const installActor = (req: Request, _res: Response, next: NextFunction) => {
  req.authenticatedEmployee = actor;
  next();
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.menuListItems.mockResolvedValue({ data: [], meta: { page: 1, limit: 20, total: 0, totalPages: 0 } });
  mocks.menuCreateVariant.mockResolvedValue({ id: "variant-1" });
  mocks.orderList.mockResolvedValue({ data: [], meta: { page: 1, limit: 20, total: 0, totalPages: 0 } });
  mocks.orderCreate.mockResolvedValue({ id: "order-1" });
  mocks.orderStatus.mockResolvedValue({ id: "order-1", status: "ACCEPTED" });
  mocks.kitchenList.mockResolvedValue({ data: [], meta: { page: 1, limit: 20, total: 0, totalPages: 0 } });
  mocks.kitchenStatus.mockResolvedValue({ id: "ticket-1", status: "READY" });
  mocks.inventoryListIngredients.mockResolvedValue({ data: [], meta: { page: 1, limit: 20, total: 0, totalPages: 0 } });
  mocks.inventoryListStock.mockResolvedValue({ data: [], meta: { page: 1, limit: 20, total: 0, totalPages: 0 } });
  mocks.inventoryMutate.mockResolvedValue({ stock: {}, transaction: {} });
  mocks.billingList.mockResolvedValue({ data: [], meta: { page: 1, limit: 20, total: 0, totalPages: 0 } });
  mocks.billingCreate.mockResolvedValue({ id: "invoice-1" });
  mocks.billingPayment.mockResolvedValue({ id: "payment-1" });
});

describe("operational menu validation", () => {
  it("coerces menu booleans and pagination and preserves false", async () => {
    const app = express();
    app.use(installActor);
    app.get("/items", validate(listMenuItemsSchema), listMenuItems);

    const response = await request(app).get(
      "/items?page=3&limit=12&isAvailable=false&search=%20Burger%20",
    );
    expect(response.status).toBe(200);
    expect(mocks.menuListItems).toHaveBeenCalledWith(actor, {
      page: 3,
      limit: 12,
      search: "Burger",
      categoryId: undefined,
      isAvailable: false,
    });
  });

  it("preserves menu variant price and default formatting", async () => {
    const app = express();
    app.use(express.json());
    app.use(installActor);
    app.post("/items/:menuItemId/variants", validate(createMenuVariantSchema), createMenuVariant);

    const response = await request(app)
      .post("/items/item-1/variants")
      .send({ name: "  Large  ", price: "129.50", isDefault: true });
    expect(response.status).toBe(201);
    expect(mocks.menuCreateVariant).toHaveBeenCalledWith(actor, "item-1", {
      name: "Large",
      price: 129.5,
      isDefault: true,
    });

    const invalid = await request(app)
      .post("/items/item-1/variants")
      .send({ name: "Large", price: "NaN" });
    expect(invalid.status).toBe(400);
  });
});

describe("operational order and kitchen validation", () => {
  it("registers order list validation and rejects invalid enums and repeated pagination", async () => {
    const app = express();
    app.use(installActor);
    app.get("/orders", validate(listOrdersSchema), listOrders);
    app.use(errorHandler);

    const invalidEnum = await request(app).get("/orders?status=UNKNOWN");
    expect(invalidEnum.status).toBe(400);
    expect(mocks.orderList).not.toHaveBeenCalled();

    const repeated = await request(app).get("/orders?page=1&page=2");
    expect(repeated.status).toBe(400);

    const valid = await request(app).get(
      "/orders?page=2&limit=10&status=PREPARING&orderType=DINE_IN&tableId=%20table-1%20",
    );
    expect(valid.status).toBe(200);
    expect(mocks.orderList).toHaveBeenCalledWith(actor, {
      page: 2,
      limit: 10,
      status: "PREPARING",
      orderType: "DINE_IN",
      tableId: "table-1",
      customerId: undefined,
      employeeId: undefined,
    });
  });

  it("validates order creation/status payloads and rejects invalid status", async () => {
    const app = express();
    app.use(express.json());
    app.use(installActor);
    app.post("/orders", validate(createOrderSchema), createOrder);
    app.patch("/orders/:id/status", validate(updateOrderStatusSchema), updateOrderStatus);
    app.use(errorHandler);

    const created = await request(app).post("/orders").send({
      orderType: "TAKEAWAY",
      items: [{ variantId: "variant-1", quantity: 2, modifierIds: [] }],
    });
    expect(created.status).toBe(201);
    expect(mocks.orderCreate).toHaveBeenCalled();

    const status = await request(app).patch("/orders/order-1/status").send({ status: "ACCEPTED" });
    expect(status.status).toBe(200);
    expect(mocks.orderStatus).toHaveBeenCalledWith(actor, "order-1", "ACCEPTED");

    const invalid = await request(app).patch("/orders/order-1/status").send({ status: "UNKNOWN" });
    expect(invalid.status).toBe(400);
  });

  it("coerces kitchen pagination and validates ticket statuses", async () => {
    const app = express();
    app.use(installActor);
    app.get("/tickets", validate(listKitchenTicketsSchema), listKitchenTickets);
    app.use(errorHandler);

    const valid = await request(app).get("/tickets?page=2&limit=10&status=PREPARING&orderType=DINE_IN");
    expect(valid.status).toBe(200);
    expect(mocks.kitchenList).toHaveBeenCalledWith(actor, {
      page: 2,
      limit: 10,
      status: "PREPARING",
      orderType: "DINE_IN",
      tableId: undefined,
      ticketId: undefined,
    });
  });
});

describe("operational inventory validation", () => {
  it("distinguishes lowStock true, false and missing", async () => {
    const app = express();
    app.use(installActor);
    app.get("/ingredients", validate(ingredientListSchema), listIngredients);
    app.use(errorHandler);

    await request(app).get("/ingredients?lowStock=true");
    expect(mocks.inventoryListIngredients.mock.calls[0]?.[1].lowStock).toBe(true);

    await request(app).get("/ingredients?lowStock=false");
    expect(mocks.inventoryListIngredients.mock.calls[1]?.[1].lowStock).toBe(false);

    await request(app).get("/ingredients");
    expect(mocks.inventoryListIngredients.mock.calls[2]?.[1].lowStock).toBeUndefined();

    mocks.inventoryListIngredients.mockClear();
    const invalid = await request(app).get("/ingredients?lowStock=maybe");
    expect(invalid.status).toBe(400);
    expect(mocks.inventoryListIngredients).not.toHaveBeenCalled();
  });

  it("preserves stock decimal strings and rejects invalid quantities", async () => {
    const app = express();
    app.use(express.json());
    app.use(installActor);
    app.post("/stock/:id/adjustments", validate(stockMutationSchema), adjustStock);
    app.use(errorHandler);

    const valid = await request(app)
      .post("/stock/ingredient-1/adjustments")
      .send({ quantity: "-2.50", reason: "  Adjustment  ", notes: null });
    expect(valid.status).toBe(200);
    expect(mocks.inventoryMutate).toHaveBeenCalledWith(
      actor,
      "ingredient-1",
      { quantity: "-2.50", reason: "Adjustment", notes: null },
      "ADJUSTMENT",
      "ADJUSTMENT",
    );

    mocks.inventoryMutate.mockClear();
    const invalid = await request(app)
      .post("/stock/ingredient-1/adjustments")
      .send({ quantity: "not-a-number", reason: "Adjustment" });
    expect(invalid.status).toBe(400);
    expect(mocks.inventoryMutate).not.toHaveBeenCalled();
  });
});

describe("operational billing validation", () => {
  it("preserves monetary strings and validates idempotency/payment fields", async () => {
    const app = express();
    app.use(express.json());
    app.use(installActor);
    app.post("/billing/:id/payments", validate(recordPaymentSchema), recordPayment);
    app.use(errorHandler);

    const valid = await request(app)
      .post("/billing/invoice-1/payments")
      .send({ amount: "125.50", method: "UPI", idempotencyKey: "idem-123", reference: "  ref-1  " });
    expect(valid.status).toBe(201);
    expect(mocks.billingPayment).toHaveBeenCalledWith(actor, "invoice-1", {
      amount: "125.50",
      method: "UPI",
      idempotencyKey: "idem-123",
      reference: "ref-1",
    });

    mocks.billingPayment.mockClear();
    const invalid = await request(app)
      .post("/billing/invoice-1/payments")
      .send({ amount: "0.001", method: "CASH", idempotencyKey: "idem-2" });
    expect(invalid.status).toBe(400);
    expect(mocks.billingPayment).not.toHaveBeenCalled();
  });

  it("validates billing date ranges and preserves date transformations", async () => {
    const app = express();
    app.use(installActor);
    app.get("/invoices", validate(invoiceListSchema), listInvoices);
    app.use(errorHandler);

    const valid = await request(app).get(
      "/invoices?page=2&limit=10&status=OPEN&from=2026-01-01&to=2026-01-31",
    );
    expect(valid.status).toBe(200);
    expect(mocks.billingList).toHaveBeenCalled();
    const filters = mocks.billingList.mock.calls[0]?.[1];
    expect(filters.page).toBe(2);
    expect(filters.limit).toBe(10);
    expect(filters.status).toBe("OPEN");
    expect(filters.from).toBeInstanceOf(Date);
    expect(filters.to).toBeInstanceOf(Date);

    const invalid = await request(app).get(
      "/invoices?from=2026-02-01&to=2026-01-31",
    );
    expect(invalid.status).toBe(400);
  });

  it("migrates invoice creation but preserves discount request fields", async () => {
    const app = express();
    app.use(express.json());
    app.use(installActor);
    app.post("/invoices", validate(createInvoiceSchema), createInvoice);

    const response = await request(app).post("/invoices").send({
      orderId: "order-1",
      discountId: "discount-1",
      discountReason: "  Promotion  ",
    });
    expect(response.status).toBe(201);
    expect(mocks.billingCreate).toHaveBeenCalledWith(actor, {
      orderId: "order-1",
      discountId: "discount-1",
      discountReason: "Promotion",
    });
  });
});
