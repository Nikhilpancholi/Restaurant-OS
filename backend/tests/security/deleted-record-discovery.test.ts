import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  prisma: { $transaction: vi.fn() },
  customerRepository: {
    countCustomers: vi.fn(),
    findCustomers: vi.fn(),
    findDeletedCustomers: vi.fn(),
  },
  diningTableRepository: {
    countDiningTables: vi.fn(),
    findDiningTables: vi.fn(),
  },
  menuRepository: {
    countMenuCategories: vi.fn(),
    findMenuCategories: vi.fn(),
    countMenuItems: vi.fn(),
    findMenuItems: vi.fn(),
    countMenuVariants: vi.fn(),
    findMenuVariants: vi.fn(),
    countMenuModifierGroups: vi.fn(),
    findMenuModifierGroups: vi.fn(),
    countMenuModifiers: vi.fn(),
    findMenuModifiers: vi.fn(),
    findMenuItemById: vi.fn(),
    findMenuModifierGroupById: vi.fn(),
  },
  orderRepository: {
    countOrders: vi.fn(),
    findOrders: vi.fn(),
    findDeletedOrders: vi.fn(),
  },
  inventoryRepository: {
    listDeletedIngredients: vi.fn(),
    listDeletedSuppliers: vi.fn(),
  },
}));

vi.mock("../../src/config/prisma", () => ({ prisma: mocks.prisma }));
vi.mock("../../src/modules/customer/customer.repository", () => ({
  customerRepository: mocks.customerRepository,
}));
vi.mock("../../src/modules/dining-table/dining-table.repository", () => ({
  diningTableRepository: mocks.diningTableRepository,
}));
vi.mock("../../src/modules/menu/menu.repository", () => ({
  menuRepository: mocks.menuRepository,
}));
vi.mock("../../src/modules/order/order.repository", () => ({
  orderRepository: mocks.orderRepository,
}));
vi.mock("../../src/modules/inventory/inventory.repository", () => ({
  inventoryRepository: mocks.inventoryRepository,
}));

import { customerService } from "../../src/modules/customer/customer.service";
import { diningTableService } from "../../src/modules/dining-table/dining-table.service";
import { inventoryService } from "../../src/modules/inventory/inventory.service";
import { menuService } from "../../src/modules/menu/menu.service";
import { orderService } from "../../src/modules/order/order.service";

const employee = (roleName: string) => ({
  id: `employee-${roleName.toLowerCase()}`,
  name: "Test Employee",
  email: "employee@example.invalid",
  phone: null,
  isActive: true,
  role: { id: `role-${roleName.toLowerCase()}`, name: roleName, description: null },
});

const manager = employee("MANAGER");
const chef = employee("CHEF");

beforeEach(() => {
  vi.clearAllMocks();
  mocks.prisma.$transaction.mockImplementation((queries) => Promise.all(queries));

  mocks.customerRepository.countCustomers.mockResolvedValue(1);
  mocks.customerRepository.findDeletedCustomers.mockResolvedValue([
    {
      id: "customer-deleted",
      name: "Anika Rao",
      phone: "5550100",
      email: "anika@example.invalid",
      loyaltyPoints: 450,
      deletedAt: new Date(),
    },
  ]);
  mocks.diningTableRepository.countDiningTables.mockResolvedValue(1);
  mocks.diningTableRepository.findDiningTables.mockResolvedValue([
    {
      id: "table-deleted",
      tableNumber: "T-1",
      floor: "Ground",
      capacity: 4,
      status: "AVAILABLE",
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: new Date(),
    },
  ]);

  mocks.menuRepository.countMenuCategories.mockResolvedValue(1);
  mocks.menuRepository.findMenuCategories.mockResolvedValue([
    { id: "category-deleted", name: "Snacks", deletedAt: new Date() },
  ]);
  mocks.menuRepository.countMenuItems.mockResolvedValue(1);
  mocks.menuRepository.findMenuItems.mockResolvedValue([
    {
      id: "item-deleted",
      categoryId: "category-1",
      category: { id: "category-1", name: "Snacks" },
      name: "Samosa",
      isAvailable: true,
      deletedAt: new Date(),
    },
  ]);
  mocks.menuRepository.findMenuItemById.mockResolvedValue({
    id: "item-1",
    deletedAt: null,
    category: { deletedAt: null },
  });
  mocks.menuRepository.findMenuModifierGroupById.mockResolvedValue({
    id: "group-1",
    menuItemId: "item-1",
    deletedAt: null,
  });
  mocks.menuRepository.countMenuVariants.mockResolvedValue(1);
  mocks.menuRepository.findMenuVariants.mockResolvedValue([
    {
      id: "variant-deleted",
      menuItemId: "item-1",
      name: "Large",
      price: { toFixed: () => "120.00" },
      isDefault: false,
      deletedAt: new Date(),
    },
  ]);
  mocks.menuRepository.countMenuModifierGroups.mockResolvedValue(1);
  mocks.menuRepository.findMenuModifierGroups.mockResolvedValue([
    {
      id: "group-deleted",
      menuItemId: "item-1",
      name: "Extras",
      isRequired: false,
      minSelect: 0,
      maxSelect: 2,
      deletedAt: new Date(),
    },
  ]);
  mocks.menuRepository.countMenuModifiers.mockResolvedValue(1);
  mocks.menuRepository.findMenuModifiers.mockResolvedValue([
    {
      id: "modifier-deleted",
      modifierGroupId: "group-1",
      name: "Cheese",
      priceAdjustment: { toFixed: () => "15.00" },
      isAvailable: true,
      deletedAt: new Date(),
    },
  ]);

  mocks.orderRepository.countOrders.mockResolvedValue(1);
  mocks.orderRepository.findDeletedOrders.mockResolvedValue([
    {
      id: "order-deleted",
      orderType: "TAKEAWAY",
      status: "PENDING",
      totalAmount: "999.00",
      customer: { name: "Sensitive Customer" },
      employee: { email: "employee@example.invalid" },
      items: [{ id: "order-item-secret" }],
      createdAt: new Date(),
      deletedAt: new Date(),
    },
  ]);
  mocks.inventoryRepository.listDeletedIngredients.mockResolvedValue({
    total: 1,
    data: [{
      id: "ingredient-deleted",
      name: "Rice",
      costPerUnit: "24.00",
      stock: { quantityAvailable: "10" },
      deletedAt: new Date(),
      unit: { id: "unit-1", name: "Kilogram", abbreviation: "kg" },
    }],
  });
  mocks.inventoryRepository.listDeletedSuppliers.mockResolvedValue({
    total: 1,
    data: [{
      id: "supplier-deleted",
      name: "Local Produce",
      email: "supplier@example.invalid",
      phone: "5550199",
      address: "Private address",
      deletedAt: new Date(),
    }],
  });
});

describe("deleted-record discovery service", () => {
  const page = { page: 2, limit: 5 };

  it.each([
    ["Customers", (actor: typeof manager) => customerService.listDeletedCustomers(actor, page)],
    ["DiningTables", (actor: typeof manager) => diningTableService.listDeletedDiningTables(actor, page)],
    ["MenuCategories", (actor: typeof manager) => menuService.listDeletedMenuCategories(actor, page)],
    ["MenuItems", (actor: typeof manager) => menuService.listDeletedMenuItems(actor, page)],
    ["MenuVariants", (actor: typeof manager) => menuService.listDeletedMenuVariants(actor, "item-1", page)],
    ["MenuModifierGroups", (actor: typeof manager) => menuService.listDeletedMenuModifierGroups(actor, "item-1", page)],
    ["MenuModifiers", (actor: typeof manager) => menuService.listDeletedMenuModifiers(actor, "group-1", page)],
    ["Orders", (actor: typeof manager) => orderService.listDeletedOrders(actor, page)],
    ["Ingredients", (actor: typeof manager) => inventoryService.listDeletedIngredients(actor, page)],
    ["Suppliers", (actor: typeof manager) => inventoryService.listDeletedSuppliers(actor, page)],
  ] as const)("%s requires restore access and paginates for admins", async (_, discover) => {
    await expect(discover(employee("WAITER"))).rejects.toMatchObject({ statusCode: 403 });
    const result = await discover(employee("ADMIN"));
    expect("meta" in result ? result.meta : result.pagination).toEqual({
      ...page, total: 1, totalPages: 1,
    });
  });

  it("keeps active lists scoped to undeleted rows and preserves active order details", async () => {
    const order = { id: "active", totalAmount: "90.00", items: [{ id: "line" }] };
    mocks.orderRepository.findOrders.mockResolvedValueOnce([order]);
    mocks.customerRepository.findCustomers.mockResolvedValueOnce([]);
    const menu = mocks.menuRepository;
    const menuLists = [
      menu.findMenuCategories, menu.findMenuItems, menu.findMenuVariants,
      menu.findMenuModifierGroups, menu.findMenuModifiers,
    ];
    for (const list of menuLists) list.mockResolvedValueOnce([]);
    mocks.diningTableRepository.findDiningTables.mockResolvedValueOnce([]);

    await customerService.listCustomers(manager, page);
    await diningTableService.listDiningTables(manager, page);
    await menuService.listMenuCategories(manager, page);
    await menuService.listMenuItems(manager, page);
    await menuService.listMenuVariants(manager, "item-1", page);
    await menuService.listMenuModifierGroups(manager, "item-1", page);
    await menuService.listMenuModifiers(manager, "group-1", page);
    expect((await orderService.listOrders(manager, page)).data).toEqual([order]);

    for (const list of [
      mocks.customerRepository.findCustomers, mocks.diningTableRepository.findDiningTables,
      ...menuLists, mocks.orderRepository.findOrders,
    ]) {
      expect(list).toHaveBeenCalledWith(mocks.prisma, expect.objectContaining({
        where: expect.objectContaining({ deletedAt: null }), skip: 5, take: 5,
      }));
    }
  });

  it("separates active and deleted inventory counts and pages", async () => {
    const { inventoryRepository } = await vi.importActual<
      typeof import("../../src/modules/inventory/inventory.repository")
    >("../../src/modules/inventory/inventory.repository");
    const model = () => ({ count: vi.fn().mockResolvedValue(0), findMany: vi.fn().mockResolvedValue([]) });
    const ingredient = model();
    const supplier = model();
    const db = { ingredient, supplier } as unknown as Parameters<typeof inventoryRepository.listIngredients>[0];
    await inventoryRepository.listIngredients(db, page);
    await inventoryRepository.listDeletedIngredients(db, page);
    await inventoryRepository.listSuppliers(db, page.page, page.limit);
    await inventoryRepository.listDeletedSuppliers(db, page.page, page.limit);
    for (const table of [ingredient, supplier]) {
      for (const [index, deletedAt] of [null, { not: null }].entries()) {
        const where = { deletedAt };
        expect(table.count).toHaveBeenNthCalledWith(index + 1, { where });
        expect(table.findMany).toHaveBeenNthCalledWith(index + 1,
          expect.objectContaining({ where, skip: 5, take: 5 }));
      }
    }
  });

  it("restricts discovery to the corresponding restore roles", async () => {
    await expect(customerService.listDeletedCustomers(chef, { page: 1, limit: 20 })).rejects.toThrow("Forbidden");
    await expect(diningTableService.listDeletedDiningTables(chef, { page: 1, limit: 20 })).rejects.toThrow("Forbidden");
    await expect(menuService.listDeletedMenuCategories(chef, { page: 1, limit: 20 })).rejects.toThrow("Forbidden");
    await expect(orderService.listDeletedOrders(chef)).rejects.toThrow("Forbidden");
    await expect(inventoryService.listDeletedIngredients(chef, { page: 1, limit: 20 })).rejects.toThrow("Forbidden");
    expect(mocks.customerRepository.findDeletedCustomers).not.toHaveBeenCalled();
    expect(mocks.orderRepository.findDeletedOrders).not.toHaveBeenCalled();
  });

  it("filters deleted customers by name and returns no contact or loyalty fields", async () => {
    const result = await customerService.listDeletedCustomers(manager, {
      page: 2,
      limit: 5,
      search: "Anika",
    });

    expect(mocks.customerRepository.countCustomers).toHaveBeenCalledWith(
      mocks.prisma,
      { deletedAt: { not: null }, name: { contains: "Anika" } }
    );
    expect(result.data[0]).not.toHaveProperty("phone");
    expect(result.data[0]).not.toHaveProperty("email");
    expect(result.data[0]).not.toHaveProperty("loyaltyPoints");
    expect(result.pagination).toMatchObject({ page: 2, limit: 5, total: 1 });
  });

  it("scopes menu child discovery to active parents and returns paginated deleted records", async () => {
    await menuService.listDeletedMenuCategories(manager, { page: 1, limit: 10, search: "Snack" });
    await menuService.listDeletedMenuItems(manager, {
      page: 1,
      limit: 10,
      categoryId: "category-1",
      search: "Samosa",
    });
    const variants = await menuService.listDeletedMenuVariants(manager, "item-1", {
      page: 1,
      limit: 10,
      search: "Large",
    });
    await menuService.listDeletedMenuModifierGroups(manager, "item-1", {
      page: 1,
      limit: 10,
      search: "Extras",
    });
    await menuService.listDeletedMenuModifiers(manager, "group-1", {
      page: 1,
      limit: 10,
      search: "Cheese",
    });

    expect(mocks.menuRepository.countMenuCategories).toHaveBeenCalledWith(
      mocks.prisma,
      expect.objectContaining({ deletedAt: { not: null }, OR: expect.any(Array) })
    );
    expect(mocks.menuRepository.countMenuItems).toHaveBeenCalledWith(
      mocks.prisma,
      expect.objectContaining({
        deletedAt: { not: null },
        categoryId: "category-1",
        OR: expect.any(Array),
      })
    );
    expect(mocks.menuRepository.countMenuVariants).toHaveBeenCalledWith(
      mocks.prisma,
      expect.objectContaining({ deletedAt: { not: null }, menuItemId: "item-1", name: { contains: "Large" } })
    );
    expect(mocks.menuRepository.countMenuModifierGroups).toHaveBeenCalledWith(
      mocks.prisma,
      expect.objectContaining({ deletedAt: { not: null }, menuItemId: "item-1" })
    );
    expect(mocks.menuRepository.countMenuModifiers).toHaveBeenCalledWith(
      mocks.prisma,
      expect.objectContaining({ deletedAt: { not: null }, modifierGroupId: "group-1" })
    );
    expect(mocks.menuRepository.findMenuItemById).toHaveBeenCalledWith(mocks.prisma, "item-1");
    expect(variants.data[0]).toMatchObject({ id: "variant-deleted", price: "120.00" });
  });

  it("does not discover restorable menu children under deleted parents", async () => {
    mocks.menuRepository.findMenuItemById.mockResolvedValue({
      id: "item-deleted",
      deletedAt: new Date(),
      category: { deletedAt: null },
    });

    await expect(
      menuService.listDeletedMenuVariants(manager, "item-deleted", { page: 1, limit: 10 })
    ).rejects.toThrow("Cannot restore menu variant because its menu item is deleted");
    expect(mocks.menuRepository.countMenuVariants).not.toHaveBeenCalled();

    mocks.menuRepository.findMenuModifierGroupById.mockResolvedValue({
      id: "group-deleted",
      menuItemId: "item-1",
      deletedAt: new Date(),
    });
    await expect(
      menuService.listDeletedMenuModifiers(manager, "group-deleted", { page: 1, limit: 10 })
    ).rejects.toThrow("Menu modifier group not found");
    expect(mocks.menuRepository.countMenuModifiers).not.toHaveBeenCalled();
  });

  it("blocks all nested discovery when the menu item's category is deleted", async () => {
    const menu = mocks.menuRepository;
    menu.findMenuItemById.mockResolvedValue({
      id: "item-1",
      deletedAt: null,
      category: { deletedAt: new Date() },
    });
    await expect(menuService.listDeletedMenuVariants(manager, "item-1", page))
      .rejects.toMatchObject({ statusCode: 409 });
    await expect(menuService.listDeletedMenuModifierGroups(manager, "item-1", page))
      .rejects.toMatchObject({ statusCode: 409 });
    await expect(menuService.listDeletedMenuModifiers(manager, "group-1", page))
      .rejects.toMatchObject({ statusCode: 409 });
    expect(menu.findMenuVariants).not.toHaveBeenCalled();
    expect(menu.findMenuModifierGroups).not.toHaveBeenCalled();
    expect(menu.findMenuModifiers).not.toHaveBeenCalled();
  });

  it("returns deleted order summaries without linked personal or financial data", async () => {
    const result = await orderService.listDeletedOrders(manager, {
      page: 1,
      limit: 10,
      search: "order-deleted",
      tableId: "table-1",
    });

    expect(mocks.orderRepository.countOrders).toHaveBeenCalledWith(
      mocks.prisma,
      expect.objectContaining({
        deletedAt: { not: null },
        id: { contains: "order-deleted" },
        tableId: "table-1",
      })
    );
    expect(result.data[0]).toEqual({
      id: "order-deleted",
      orderType: "TAKEAWAY",
      status: "PENDING",
      createdAt: expect.any(Date),
      deletedAt: expect.any(Date),
    });
    expect(result.data[0]).not.toHaveProperty("customer");
    expect(result.data[0]).not.toHaveProperty("employee");
    expect(result.data[0]).not.toHaveProperty("totalAmount");
  });

  it("keeps inventory deleted discovery write-role restricted and limits returned fields", async () => {
    const ingredients = await inventoryService.listDeletedIngredients(manager, {
      page: 1,
      limit: 10,
      search: "Rice",
    });
    const suppliers = await inventoryService.listDeletedSuppliers(manager, {
      page: 1,
      limit: 10,
      search: "Local",
    });

    expect(ingredients.data[0]).not.toHaveProperty("costPerUnit");
    expect(ingredients.data[0]).not.toHaveProperty("stock");
    expect(suppliers.data[0]).not.toHaveProperty("email");
    expect(suppliers.data[0]).not.toHaveProperty("phone");
    expect(mocks.inventoryRepository.listDeletedIngredients).toHaveBeenCalledWith(
      mocks.prisma,
      { page: 1, limit: 10, search: "Rice" }
    );
  });

  it("filters deleted dining tables and preserves table pagination fields", async () => {
    const result = await diningTableService.listDeletedDiningTables(manager, {
      page: 1,
      limit: 5,
      floor: "Ground",
      search: "T-1",
    });

    expect(mocks.diningTableRepository.countDiningTables).toHaveBeenCalledWith(
      mocks.prisma,
      expect.objectContaining({
        deletedAt: { not: null },
        floor: "Ground",
        OR: expect.any(Array),
      })
    );
    expect(result.data[0]).toMatchObject({
      id: "table-deleted",
      tableNumber: "T-1",
      deletedAt: expect.any(Date),
    });
  });
});
