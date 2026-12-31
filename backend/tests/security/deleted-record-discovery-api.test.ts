import express, { type NextFunction, type Request, type Response } from "express";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

const services = vi.hoisted(() => ({
  customer: { listDeletedCustomers: vi.fn() },
  diningTable: { listDeletedDiningTables: vi.fn() },
  menu: {
    listDeletedMenuCategories: vi.fn(),
    listDeletedMenuItems: vi.fn(),
    listDeletedMenuVariants: vi.fn(),
    listDeletedMenuModifierGroups: vi.fn(),
    listDeletedMenuModifiers: vi.fn(),
  },
  order: { listDeletedOrders: vi.fn() },
  inventory: {
    listDeletedIngredients: vi.fn(),
    listDeletedSuppliers: vi.fn(),
  },
}));

vi.mock("../../src/middlewares/auth.middleware", () => ({
  requireAuth: (_req: Request, _res: Response, next: NextFunction) => next(),
}));
vi.mock("../../src/modules/customer/customer.service", () => ({
  customerService: services.customer,
}));
vi.mock("../../src/modules/dining-table/dining-table.service", () => ({
  diningTableService: services.diningTable,
}));
vi.mock("../../src/modules/menu/menu.service", () => ({
  menuService: services.menu,
}));
vi.mock("../../src/modules/order/order.service", () => ({
  orderService: services.order,
}));
vi.mock("../../src/modules/inventory/inventory.service", () => ({
  inventoryService: services.inventory,
}));

import customerRoutes from "../../src/modules/customer/customer.routes";
import diningTableRoutes from "../../src/modules/dining-table/dining-table.routes";
import inventoryRoutes from "../../src/modules/inventory/inventory.routes";
import menuRoutes from "../../src/modules/menu/menu.routes";
import orderRoutes from "../../src/modules/order/order.routes";
import { errorHandler } from "../../src/middlewares/error.middleware";

const manager = {
  id: "manager",
  name: "Test Manager",
  email: "manager@example.invalid",
  phone: null,
  isActive: true,
  role: { id: "role-manager", name: "MANAGER", description: null },
};

const app = express();
app.use(express.json());
app.use((req, _res, next) => {
  req.authenticatedEmployee = manager;
  next();
});
app.use("/api/v1/customers", customerRoutes);
app.use("/api/v1/dining-tables", diningTableRoutes);
app.use("/api/v1/menu", menuRoutes);
app.use("/api/v1/orders", orderRoutes);
app.use("/api/v1/inventory", inventoryRoutes);
app.use(errorHandler);

beforeEach(() => {
  vi.clearAllMocks();
  for (const service of [
    services.customer.listDeletedCustomers,
    services.diningTable.listDeletedDiningTables,
    services.menu.listDeletedMenuCategories,
    services.menu.listDeletedMenuItems,
    services.menu.listDeletedMenuVariants,
    services.menu.listDeletedMenuModifierGroups,
    services.menu.listDeletedMenuModifiers,
    services.order.listDeletedOrders,
    services.inventory.listDeletedIngredients,
    services.inventory.listDeletedSuppliers,
  ]) {
    service.mockResolvedValue({
      data: [],
      pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
      meta: { page: 1, limit: 20, total: 0, totalPages: 0 },
    });
  }
});

describe("deleted-record discovery API routes", () => {
  it("routes deleted collections before parameterized IDs and applies parent filters", async () => {
    await request(app)
      .get("/api/v1/customers/deleted?page=2&limit=5&search=Anika")
      .expect(200);
    await request(app)
      .get("/api/v1/dining-tables/deleted?page=2&limit=5&floor=Ground")
      .expect(200);
    await request(app)
      .get("/api/v1/menu/categories/deleted?page=2&limit=5&search=Snack")
      .expect(200);
    await request(app)
      .get("/api/v1/menu/items/deleted?page=2&limit=5&categoryId=category-1")
      .expect(200);
    await request(app)
      .get("/api/v1/menu/items/item-1/variants/deleted?page=2&limit=5&search=Large")
      .expect(200);
    await request(app)
      .get("/api/v1/menu/items/item-1/modifier-groups/deleted?page=2&limit=5")
      .expect(200);
    await request(app)
      .get("/api/v1/menu/modifier-groups/group-1/modifiers/deleted?page=2&limit=5")
      .expect(200);
    await request(app)
      .get("/api/v1/orders/deleted?page=2&limit=5&search=order-1")
      .expect(200);
    await request(app)
      .get("/api/v1/inventory/ingredients/deleted?page=2&limit=5&search=Rice")
      .expect(200);
    await request(app)
      .get("/api/v1/inventory/suppliers/deleted?page=2&limit=5&search=Local")
      .expect(200);

    expect(services.customer.listDeletedCustomers).toHaveBeenCalledWith(manager, {
      page: 2,
      limit: 5,
      search: "Anika",
    });
    expect(services.menu.listDeletedMenuVariants).toHaveBeenCalledWith(
      manager,
      "item-1",
      { page: 2, limit: 5, search: "Large" }
    );
    expect(services.menu.listDeletedMenuModifiers).toHaveBeenCalledWith(
      manager,
      "group-1",
      { page: 2, limit: 5 }
    );
    expect(services.order.listDeletedOrders).toHaveBeenCalledWith(manager, {
      page: 2,
      limit: 5,
      search: "order-1",
    });
  });

  it("rejects unexpected discovery query fields", async () => {
    await request(app)
      .get("/api/v1/customers/deleted?includeContactDetails=true")
      .expect(400);

    expect(services.customer.listDeletedCustomers).not.toHaveBeenCalled();
  });
});
