import bcrypt from "bcrypt";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import app from "../src/app";
import { prisma } from "../src/config/prisma";

const API_PREFIX = "/api/v1";

type RoleName = "ADMIN" | "MANAGER" | "WAITER" | "CASHIER" | "CHEF";

const baseRoles: RoleName[] = ["ADMIN", "MANAGER", "WAITER", "CASHIER", "CHEF"];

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
  ]);
}

async function ensureRoles() {
  for (const roleName of baseRoles) {
    await prisma.role.upsert({
      where: { name: roleName },
      update: {},
      create: {
        name: roleName,
        description: `${roleName} access`,
      },
    });
  }
}

async function createEmployee(roleName: RoleName, emailSuffix = "@example.com") {
  const role = await prisma.role.findUniqueOrThrow({ where: { name: roleName } });
  const email = `${roleName.toLowerCase()}.${Date.now()}.${Math.random().toString(16).slice(2)}${emailSuffix}`;
  const passwordHash = await bcrypt.hash("Password123!", 10);

  const employee = await prisma.employee.create({
    data: {
      name: `${roleName} Staff`,
      email,
      password: passwordHash,
      roleId: role.id,
      isActive: true,
    },
    include: { role: true },
  });

  return employee;
}

async function loginAs(roleName: RoleName) {
  const employee = await createEmployee(roleName);
  const loginResponse = await request(app)
    .post(`${API_PREFIX}/auth/login`)
    .send({ email: employee.email, password: "Password123!" })
    .expect(200);

  return {
    employee,
    accessToken: loginResponse.body.data.accessToken,
    authHeader: `Bearer ${loginResponse.body.data.accessToken}`,
  };
}

async function createRestaurantFixtures() {
  const category = await prisma.menuCategory.create({
    data: {
      name: "Pizzas",
      description: "Pizza menu",
      displayOrder: 1,
      isActive: true,
    },
  });

  const menuItemA = await prisma.menuItem.create({
    data: {
      categoryId: category.id,
      name: "Margherita Pizza",
      description: "Classic pizza",
      isAvailable: true,
    },
  });

  const menuItemB = await prisma.menuItem.create({
    data: {
      categoryId: category.id,
      name: "Pepperoni Pizza",
      description: "Pepperoni pizza",
      isAvailable: true,
    },
  });

  const regularVariant = await prisma.menuVariant.create({
    data: {
      menuItemId: menuItemA.id,
      name: "Regular",
      price: 299,
      isDefault: true,
    },
  });

  const mediumVariant = await prisma.menuVariant.create({
    data: {
      menuItemId: menuItemA.id,
      name: "Medium",
      price: 399,
      isDefault: false,
    },
  });

  const largeVariant = await prisma.menuVariant.create({
    data: {
      menuItemId: menuItemA.id,
      name: "Large",
      price: 499,
      isDefault: false,
    },
  });

  const otherVariant = await prisma.menuVariant.create({
    data: {
      menuItemId: menuItemB.id,
      name: "Regular",
      price: 350,
      isDefault: true,
    },
  });

  const extraToppingsGroup = await prisma.modifierGroup.create({
    data: {
      menuItemId: menuItemA.id,
      name: "Extra Toppings",
      isRequired: false,
      minSelect: 0,
      maxSelect: 3,
    },
  });

  const sauceGroup = await prisma.modifierGroup.create({
    data: {
      menuItemId: menuItemA.id,
      name: "Choose Sauce",
      isRequired: true,
      minSelect: 1,
      maxSelect: 1,
    },
  });

  const extraCheese = await prisma.modifier.create({
    data: {
      modifierGroupId: extraToppingsGroup.id,
      name: "Extra Cheese",
      priceAdjustment: 40,
      isAvailable: true,
    },
  });

  const mushrooms = await prisma.modifier.create({
    data: {
      modifierGroupId: extraToppingsGroup.id,
      name: "Mushrooms",
      priceAdjustment: 30,
      isAvailable: true,
    },
  });

  const jalapenos = await prisma.modifier.create({
    data: {
      modifierGroupId: extraToppingsGroup.id,
      name: "Jalapeños",
      priceAdjustment: 20,
      isAvailable: true,
    },
  });

  const blackOlives = await prisma.modifier.create({
    data: {
      modifierGroupId: extraToppingsGroup.id,
      name: "Black Olives",
      priceAdjustment: 25,
      isAvailable: true,
    },
  });

  const classicMayo = await prisma.modifier.create({
    data: {
      modifierGroupId: sauceGroup.id,
      name: "Classic Mayo",
      priceAdjustment: 10,
      isAvailable: true,
    },
  });

  const mintMayo = await prisma.modifier.create({
    data: {
      modifierGroupId: sauceGroup.id,
      name: "Mint Mayo",
      priceAdjustment: 15,
      isAvailable: true,
    },
  });

  const spicyMayo = await prisma.modifier.create({
    data: {
      modifierGroupId: sauceGroup.id,
      name: "Spicy Mayo",
      priceAdjustment: 20,
      isAvailable: true,
    },
  });

  const customer = await prisma.customer.create({
    data: {
      name: "Jane Customer",
      email: `customer.${Date.now()}@example.com`,
      phone: `+1${Date.now().toString().slice(-9)}`,
      loyaltyPoints: 0,
      totalOrders: 0,
    },
  });

  const tableA = await prisma.diningTable.create({
    data: {
      tableNumber: `A-${Date.now()}`,
      floor: "Ground",
      capacity: 4,
      status: "AVAILABLE",
    },
  });

  const tableB = await prisma.diningTable.create({
    data: {
      tableNumber: `B-${Date.now() + 1}`,
      floor: "Ground",
      capacity: 2,
      status: "AVAILABLE",
    },
  });

  const tableC = await prisma.diningTable.create({
    data: {
      tableNumber: `C-${Date.now() + 2}`,
      floor: "Upper",
      capacity: 6,
      status: "AVAILABLE",
    },
  });

  return {
    category,
    menuItemA,
    menuItemB,
    regularVariant,
    mediumVariant,
    largeVariant,
    otherVariant,
    extraToppingsGroup,
    sauceGroup,
    extraCheese,
    mushrooms,
    jalapenos,
    blackOlives,
    classicMayo,
    mintMayo,
    spicyMayo,
    customer,
    tableA,
    tableB,
    tableC,
  };
}

function buildOrderItems(variantId: string, modifierIds: string[] = [], quantity = 1) {
  return [
    {
      variantId,
      quantity,
      modifierIds,
    },
  ];
}

describe("Order E2E integration", () => {
  beforeAll(async () => {
    await ensureRoles();
  });

  beforeEach(async () => {
    await resetDatabase();
    await ensureRoles();
  });

  afterEach(async () => {
    await resetDatabase();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("should require authentication for listing and creating orders", async () => {
    await request(app).get(`${API_PREFIX}/orders`).expect(401);
    await request(app).get(`${API_PREFIX}/orders/nonexistent`).expect(401);
    await request(app).post(`${API_PREFIX}/orders`).send({ orderType: "TAKEAWAY", items: [] }).expect(401);
  });

  it("should create a TAKEAWAY order and persist full order data", async () => {
    const actor = await loginAs("WAITER");
    const fixtures = await createRestaurantFixtures();

    const response = await request(app)
      .post(`${API_PREFIX}/orders`)
      .set("Authorization", actor.authHeader)
      .send({
        orderType: "TAKEAWAY",
        customerId: fixtures.customer.id,
        items: [
          {
            variantId: fixtures.regularVariant.id,
            quantity: 2,
            modifierIds: [fixtures.extraCheese.id, fixtures.mushrooms.id, fixtures.spicyMayo.id],
          },
        ],
      })
      .expect(201);

    expect(response.body.success).toBe(true);
    const order = response.body.data.order;
    expect(order.status).toBe("PENDING");
    expect(order.orderType).toBe("TAKEAWAY");
    expect(order.customerId).toBe(fixtures.customer.id);
    expect(order.tableId).toBeNull();
    expect(order.items).toHaveLength(1);
    expect(order.items[0].modifiers).toHaveLength(3);

    const totalExpected = 299 * 2 + 40 * 2 + 30 * 2 + 20 * 2;
    expect(Number(order.totalAmount)).toBe(totalExpected);

    const dbOrder = await prisma.order.findUnique({
      where: { id: order.id },
      include: { items: { include: { modifiers: true } } },
    });

    expect(dbOrder?.status).toBe("PENDING");
    expect(dbOrder?.tableId).toBeNull();
    expect(dbOrder?.items).toHaveLength(1);
    expect(dbOrder?.items[0].modifiers).toHaveLength(3);
    expect(Number(dbOrder?.totalAmount ?? 0)).toBe(totalExpected);

    const fetched = await request(app)
      .get(`${API_PREFIX}/orders/${order.id}`)
      .set("Authorization", actor.authHeader)
      .expect(200);

    expect(fetched.body.data.order.id).toBe(order.id);
  });

  it("should create a DELIVERY order successfully", async () => {
    const actor = await loginAs("CASHIER");
    const fixtures = await createRestaurantFixtures();

    const response = await request(app)
      .post(`${API_PREFIX}/orders`)
      .set("Authorization", actor.authHeader)
      .send({
        orderType: "DELIVERY",
        customerId: fixtures.customer.id,
        items: buildOrderItems(fixtures.regularVariant.id, [fixtures.classicMayo.id], 1),
      })
      .expect(201);

    expect(response.body.data.order.orderType).toBe("DELIVERY");
    expect(response.body.data.order.status).toBe("PENDING");
    expect(response.body.data.order.tableId).toBeNull();
    expect(Number(response.body.data.order.totalAmount)).toBe(299 + 10);
  });

  it("should create a DINE_IN order and mark the table as occupied", async () => {
    const actor = await loginAs("WAITER");
    const fixtures = await createRestaurantFixtures();

    const response = await request(app)
      .post(`${API_PREFIX}/orders`)
      .set("Authorization", actor.authHeader)
      .send({
        orderType: "DINE_IN",
        tableId: fixtures.tableA.id,
        customerId: fixtures.customer.id,
        items: [
          {
            variantId: fixtures.regularVariant.id,
            quantity: 1,
            modifierIds: [fixtures.spicyMayo.id],
          },
        ],
      })
      .expect(201);

    expect(response.body.data.order.tableId).toBe(fixtures.tableA.id);
    expect(response.body.data.order.status).toBe("PENDING");

    const updatedTable = await prisma.diningTable.findUnique({ where: { id: fixtures.tableA.id } });
    expect(updatedTable?.status).toBe("OCCUPIED");
  });

  it("should reject a second active DINE_IN order for the same table", async () => {
    const actor = await loginAs("WAITER");
    const fixtures = await createRestaurantFixtures();

    await request(app)
      .post(`${API_PREFIX}/orders`)
      .set("Authorization", actor.authHeader)
      .send({
        orderType: "DINE_IN",
        tableId: fixtures.tableA.id,
        customerId: fixtures.customer.id,
        items: buildOrderItems(fixtures.regularVariant.id, [fixtures.spicyMayo.id]),
      })
      .expect(201);

    const duplicate = await request(app)
      .post(`${API_PREFIX}/orders`)
      .set("Authorization", actor.authHeader)
      .send({
        orderType: "DINE_IN",
        tableId: fixtures.tableA.id,
        customerId: fixtures.customer.id,
        items: buildOrderItems(fixtures.mediumVariant.id, [fixtures.classicMayo.id]),
      });

    expect(duplicate.status).toBe(409);
    const table = await prisma.diningTable.findUnique({ where: { id: fixtures.tableA.id } });
    expect(table?.status).toBe("OCCUPIED");
    const count = await prisma.order.count({ where: { tableId: fixtures.tableA.id, deletedAt: null } });
    expect(count).toBe(1);
  });

  it("should reject TAKEAWAY and DELIVERY orders with a tableId", async () => {
    const actor = await loginAs("WAITER");
    const fixtures = await createRestaurantFixtures();

    await request(app)
      .post(`${API_PREFIX}/orders`)
      .set("Authorization", actor.authHeader)
      .send({
        orderType: "TAKEAWAY",
        tableId: fixtures.tableA.id,
        customerId: fixtures.customer.id,
        items: buildOrderItems(fixtures.regularVariant.id, [fixtures.spicyMayo.id]),
      })
      .expect(400);

    await request(app)
      .post(`${API_PREFIX}/orders`)
      .set("Authorization", actor.authHeader)
      .send({
        orderType: "DELIVERY",
        tableId: fixtures.tableA.id,
        customerId: fixtures.customer.id,
        items: buildOrderItems(fixtures.regularVariant.id, [fixtures.spicyMayo.id]),
      })
      .expect(400);

    const count = await prisma.order.count();
    expect(count).toBe(0);
  });

  it("should reject DINE_IN orders without a tableId", async () => {
    const actor = await loginAs("WAITER");
    const fixtures = await createRestaurantFixtures();

    const response = await request(app)
      .post(`${API_PREFIX}/orders`)
      .set("Authorization", actor.authHeader)
      .send({
        orderType: "DINE_IN",
        customerId: fixtures.customer.id,
        items: buildOrderItems(fixtures.regularVariant.id, [fixtures.spicyMayo.id]),
      });

    expect(response.status).toBe(400);
    const orders = await prisma.order.count();
    expect(orders).toBe(0);
  });

  it("should reject an invalid variant id", async () => {
    const actor = await loginAs("WAITER");
    const fixtures = await createRestaurantFixtures();

    const response = await request(app)
      .post(`${API_PREFIX}/orders`)
      .set("Authorization", actor.authHeader)
      .send({
        orderType: "TAKEAWAY",
        customerId: fixtures.customer.id,
        items: buildOrderItems("invalid_variant_id", [fixtures.spicyMayo.id]),
      });

    expect(response.status).toBe(404);
    const orders = await prisma.order.count();
    expect(orders).toBe(0);
  });

  it("should reject unavailable menu items", async () => {
    const actor = await loginAs("WAITER");
    const fixtures = await createRestaurantFixtures();

    await prisma.menuItem.update({
      where: { id: fixtures.menuItemA.id },
      data: { isAvailable: false },
    });

    const response = await request(app)
      .post(`${API_PREFIX}/orders`)
      .set("Authorization", actor.authHeader)
      .send({
        orderType: "TAKEAWAY",
        customerId: fixtures.customer.id,
        items: buildOrderItems(fixtures.regularVariant.id, [fixtures.spicyMayo.id]),
      });

    expect(response.status).toBe(409);
    expect(await prisma.order.count()).toBe(0);
  });

  it("should reject invalid or unavailable modifiers", async () => {
    const actor = await loginAs("WAITER");
    const fixtures = await createRestaurantFixtures();

    const invalidModifier = await request(app)
      .post(`${API_PREFIX}/orders`)
      .set("Authorization", actor.authHeader)
      .send({
        orderType: "TAKEAWAY",
        customerId: fixtures.customer.id,
        items: buildOrderItems(fixtures.regularVariant.id, ["missing_modifier_id"]),
      });

    expect(invalidModifier.status).toBe(404);

    await prisma.modifier.update({
      where: { id: fixtures.spicyMayo.id },
      data: { isAvailable: false },
    });

    const unavailable = await request(app)
      .post(`${API_PREFIX}/orders`)
      .set("Authorization", actor.authHeader)
      .send({
        orderType: "TAKEAWAY",
        customerId: fixtures.customer.id,
        items: buildOrderItems(fixtures.regularVariant.id, [fixtures.spicyMayo.id]),
      });

    expect(unavailable.status).toBe(409);
    expect(await prisma.order.count()).toBe(0);
  });

  it("should reject modifiers belonging to a different menu item", async () => {
    const actor = await loginAs("WAITER");
    const fixtures = await createRestaurantFixtures();

    const wrongModifierGroup = await prisma.modifierGroup.create({
      data: {
        menuItemId: fixtures.menuItemB.id,
        name: "Pepperoni Extras",
        isRequired: false,
        minSelect: 0,
        maxSelect: 1,
      },
    });

    const wrongModifier = await prisma.modifier.create({
      data: {
        modifierGroupId: wrongModifierGroup.id,
        name: "Pepperoni Addon",
        priceAdjustment: 40,
        isAvailable: true,
      },
    });

    const response = await request(app)
      .post(`${API_PREFIX}/orders`)
      .set("Authorization", actor.authHeader)
      .send({
        orderType: "TAKEAWAY",
        customerId: fixtures.customer.id,
        items: buildOrderItems(fixtures.regularVariant.id, [wrongModifier.id]),
      });

    expect(response.status).toBe(400);
    expect(await prisma.order.count()).toBe(0);
  });

  it("should enforce required modifier groups and accept valid sauce selection", async () => {
    const actor = await loginAs("WAITER");
    const fixtures = await createRestaurantFixtures();

    const missingSauce = await request(app)
      .post(`${API_PREFIX}/orders`)
      .set("Authorization", actor.authHeader)
      .send({
        orderType: "TAKEAWAY",
        customerId: fixtures.customer.id,
        items: buildOrderItems(fixtures.regularVariant.id, []),
      });

    expect(missingSauce.status).toBe(400);

    const valid = await request(app)
      .post(`${API_PREFIX}/orders`)
      .set("Authorization", actor.authHeader)
      .send({
        orderType: "TAKEAWAY",
        customerId: fixtures.customer.id,
        items: buildOrderItems(fixtures.regularVariant.id, [fixtures.spicyMayo.id]),
      });

    expect(valid.status).toBe(201);
    expect(valid.body.data.order.status).toBe("PENDING");
  });

  it("should enforce modifier max selection rules", async () => {
    const actor = await loginAs("WAITER");
    const fixtures = await createRestaurantFixtures();

    const tooMany = await request(app)
      .post(`${API_PREFIX}/orders`)
      .set("Authorization", actor.authHeader)
      .send({
        orderType: "TAKEAWAY",
        customerId: fixtures.customer.id,
        items: buildOrderItems(fixtures.regularVariant.id, [
          fixtures.extraCheese.id,
          fixtures.mushrooms.id,
          fixtures.jalapenos.id,
          fixtures.blackOlives.id,
          fixtures.spicyMayo.id,
        ]),
      });

    expect(tooMany.status).toBe(400);
    const orderCount = await prisma.order.count();
    expect(orderCount).toBe(0);
  });

  it("should reject duplicate modifier ids", async () => {
    const actor = await loginAs("WAITER");
    const fixtures = await createRestaurantFixtures();

    const response = await request(app)
      .post(`${API_PREFIX}/orders`)
      .set("Authorization", actor.authHeader)
      .send({
        orderType: "TAKEAWAY",
        customerId: fixtures.customer.id,
        items: [
          {
            variantId: fixtures.regularVariant.id,
            quantity: 1,
            modifierIds: [fixtures.extraCheese.id, fixtures.extraCheese.id],
          },
        ],
      });

    expect(response.status).toBe(400);
    expect(await prisma.order.count()).toBe(0);
  });

  it("should reject invalid quantities and empty items inputs", async () => {
    const actor = await loginAs("WAITER");
    const fixtures = await createRestaurantFixtures();

    const cases = [
      { quantity: 0 },
      { quantity: -1 },
      { quantity: 1.5 },
      {},
    ];

    for (const quantityCase of cases) {
      const payload: Record<string, unknown> = {
        orderType: "TAKEAWAY",
        customerId: fixtures.customer.id,
        items: [
          {
            variantId: fixtures.regularVariant.id,
            ...(quantityCase.quantity !== undefined ? { quantity: quantityCase.quantity } : {}),
            modifierIds: [fixtures.spicyMayo.id],
          },
        ],
      };

      const response = await request(app)
        .post(`${API_PREFIX}/orders`)
        .set("Authorization", actor.authHeader)
        .send(payload);

      expect(response.status).toBe(400);
    }

    const emptyItems = await request(app)
      .post(`${API_PREFIX}/orders`)
      .set("Authorization", actor.authHeader)
      .send({
        orderType: "TAKEAWAY",
        customerId: fixtures.customer.id,
        items: [],
      });

    expect(emptyItems.status).toBe(400);
  });

  it("should reject client-controlled pricing and compute totals from database values", async () => {
    const actor = await loginAs("WAITER");
    const fixtures = await createRestaurantFixtures();

    const response = await request(app)
      .post(`${API_PREFIX}/orders`)
      .set("Authorization", actor.authHeader)
      .send({
        orderType: "TAKEAWAY",
        customerId: fixtures.customer.id,
        items: [
          {
            variantId: fixtures.regularVariant.id,
            quantity: 2,
            modifierIds: [fixtures.extraCheese.id, fixtures.mushrooms.id, fixtures.spicyMayo.id],
            price: 0.01,
          },
        ],
        totalAmount: 0.01,
      });

    expect(response.status).toBe(400);
    const orderCount = await prisma.order.count();
    expect(orderCount).toBe(0);

    const valid = await request(app)
      .post(`${API_PREFIX}/orders`)
      .set("Authorization", actor.authHeader)
      .send({
        orderType: "TAKEAWAY",
        customerId: fixtures.customer.id,
        items: [
          {
            variantId: fixtures.regularVariant.id,
            quantity: 2,
            modifierIds: [fixtures.extraCheese.id, fixtures.mushrooms.id, fixtures.spicyMayo.id],
          },
        ],
      })
      .expect(201);

    const totalExpected = 299 * 2 + 40 * 2 + 30 * 2 + 20 * 2;
    expect(Number(valid.body.data.order.totalAmount)).toBe(totalExpected);
  });

  it("should preserve historical price snapshots after menu price changes", async () => {
    const actor = await loginAs("WAITER");
    const fixtures = await createRestaurantFixtures();

    const order = await request(app)
      .post(`${API_PREFIX}/orders`)
      .set("Authorization", actor.authHeader)
      .send({
        orderType: "TAKEAWAY",
        customerId: fixtures.customer.id,
        items: [
          {
            variantId: fixtures.regularVariant.id,
            quantity: 1,
            modifierIds: [fixtures.extraCheese.id, fixtures.spicyMayo.id],
          },
        ],
      })
      .expect(201);

    await prisma.menuVariant.update({ where: { id: fixtures.regularVariant.id }, data: { price: 999 } });
    await prisma.modifier.update({ where: { id: fixtures.extraCheese.id }, data: { priceAdjustment: 77 } });

    const fetched = await request(app)
      .get(`${API_PREFIX}/orders/${order.body.data.order.id}`)
      .set("Authorization", actor.authHeader)
      .expect(200);

    expect(Number(fetched.body.data.order.items[0].price)).toBe(359);
    expect(Number(fetched.body.data.order.items[0].modifiers[0].priceAdjustment)).toBe(40);
  });

  it("should update a pending order and recalculate the total atomically", async () => {
    const actor = await loginAs("WAITER");
    const fixtures = await createRestaurantFixtures();

    const initial = await request(app)
      .post(`${API_PREFIX}/orders`)
      .set("Authorization", actor.authHeader)
      .send({
        orderType: "TAKEAWAY",
        customerId: fixtures.customer.id,
        items: buildOrderItems(fixtures.regularVariant.id, [fixtures.spicyMayo.id]),
      })
      .expect(201);

    const update = await request(app)
      .patch(`${API_PREFIX}/orders/${initial.body.data.order.id}`)
      .set("Authorization", actor.authHeader)
      .send({
        items: [
          {
            variantId: fixtures.mediumVariant.id,
            quantity: 2,
            modifierIds: [fixtures.extraCheese.id, fixtures.mintMayo.id],
          },
        ],
      })
      .expect(200);

    expect(update.body.data.order.totalAmount).toBeDefined();
    expect(Number(update.body.data.order.totalAmount)).toBe(399 * 2 + 40 * 2 + 15 * 2);

    const dbOrder = await prisma.order.findUnique({
      where: { id: initial.body.data.order.id },
      include: { items: { include: { modifiers: true } } },
    });

    expect(dbOrder?.items).toHaveLength(1);
    expect(dbOrder?.items[0].variantId).toBe(fixtures.mediumVariant.id);
    expect(Number(dbOrder?.totalAmount ?? 0)).toBe(399 * 2 + 40 * 2 + 15 * 2);
  });

  it("should reject updates for non-pending orders", async () => {
    const actor = await loginAs("MANAGER");
    const fixtures = await createRestaurantFixtures();

    const order = await request(app)
      .post(`${API_PREFIX}/orders`)
      .set("Authorization", actor.authHeader)
      .send({
        orderType: "TAKEAWAY",
        customerId: fixtures.customer.id,
        items: buildOrderItems(fixtures.regularVariant.id, [fixtures.spicyMayo.id]),
      })
      .expect(201);

    await request(app)
      .patch(`${API_PREFIX}/orders/${order.body.data.order.id}/status`)
      .set("Authorization", actor.authHeader)
      .send({ status: "ACCEPTED" })
      .expect(200);

    const response = await request(app)
      .patch(`${API_PREFIX}/orders/${order.body.data.order.id}`)
      .set("Authorization", actor.authHeader)
      .send({
        items: [
          {
            variantId: fixtures.mediumVariant.id,
            quantity: 3,
            modifierIds: [fixtures.classicMayo.id],
          },
        ],
      });

    expect(response.status).toBe(409);
    const dbOrder = await prisma.order.findUnique({ where: { id: order.body.data.order.id }, include: { items: true } });
    expect(dbOrder?.items[0].variantId).toBe(fixtures.regularVariant.id);
  });

  it("should follow the valid status lifecycle and reject invalid transitions", async () => {
    const actor = await loginAs("MANAGER");
    const fixtures = await createRestaurantFixtures();

    const order = await request(app)
      .post(`${API_PREFIX}/orders`)
      .set("Authorization", actor.authHeader)
      .send({
        orderType: "TAKEAWAY",
        customerId: fixtures.customer.id,
        items: buildOrderItems(fixtures.regularVariant.id, [fixtures.spicyMayo.id]),
      })
      .expect(201);

    const ids = ["PENDING", "ACCEPTED", "PREPARING", "READY", "SERVED", "COMPLETED"] as const;
    let currentId = order.body.data.order.id;

    for (const nextStatus of ids.slice(1)) {
      const response = await request(app)
        .patch(`${API_PREFIX}/orders/${currentId}/status`)
        .set("Authorization", actor.authHeader)
        .send({ status: nextStatus });

      expect(response.status).toBe(200);

      const persisted = await prisma.order.findUnique({ where: { id: currentId } });
      expect(persisted?.status).toBe(nextStatus);
    }

    const invalid = await request(app)
      .patch(`${API_PREFIX}/orders/${order.body.data.order.id}/status`)
      .set("Authorization", actor.authHeader)
      .send({ status: "PENDING" });

    expect(invalid.status).toBe(400);
  });

  it("should allow cancellation and reject later status changes", async () => {
    const actor = await loginAs("WAITER");
    const fixtures = await createRestaurantFixtures();

    const order = await request(app)
      .post(`${API_PREFIX}/orders`)
      .set("Authorization", actor.authHeader)
      .send({
        orderType: "TAKEAWAY",
        customerId: fixtures.customer.id,
        items: buildOrderItems(fixtures.regularVariant.id, [fixtures.spicyMayo.id]),
      })
      .expect(201);

    await request(app)
      .patch(`${API_PREFIX}/orders/${order.body.data.order.id}/status`)
      .set("Authorization", actor.authHeader)
      .send({ status: "CANCELLED" })
      .expect(200);

    const cancelled = await prisma.order.findUnique({ where: { id: order.body.data.order.id } });
    expect(cancelled?.status).toBe("CANCELLED");

    const blocked = await request(app)
      .patch(`${API_PREFIX}/orders/${order.body.data.order.id}/status`)
      .set("Authorization", actor.authHeader)
      .send({ status: "ACCEPTED" });

    expect(blocked.status).toBe(403);
  });

  it("should list orders with filters and not include soft-deleted entries", async () => {
    const actor = await loginAs("ADMIN");
    const fixtures = await createRestaurantFixtures();

    await request(app)
      .post(`${API_PREFIX}/orders`)
      .set("Authorization", actor.authHeader)
      .send({
        orderType: "TAKEAWAY",
        customerId: fixtures.customer.id,
        items: buildOrderItems(fixtures.regularVariant.id, [fixtures.spicyMayo.id]),
      });

    await request(app)
      .post(`${API_PREFIX}/orders`)
      .set("Authorization", actor.authHeader)
      .send({
        orderType: "DINE_IN",
        tableId: fixtures.tableB.id,
        customerId: fixtures.customer.id,
        items: buildOrderItems(fixtures.mediumVariant.id, [fixtures.classicMayo.id]),
      });

    const list = await request(app)
      .get(`${API_PREFIX}/orders?status=PENDING&orderType=TAKEAWAY&customerId=${fixtures.customer.id}`)
      .set("Authorization", actor.authHeader)
      .expect(200);

    expect(list.body.data.data.length).toBeGreaterThanOrEqual(1);
    expect(list.body.data.pagination.total).toBeGreaterThanOrEqual(1);

    const order = await request(app)
      .post(`${API_PREFIX}/orders`)
      .set("Authorization", actor.authHeader)
      .send({
        orderType: "TAKEAWAY",
        customerId: fixtures.customer.id,
        items: buildOrderItems(fixtures.regularVariant.id, [fixtures.spicyMayo.id]),
      })
      .expect(201);

    await request(app)
      .delete(`${API_PREFIX}/orders/${order.body.data.order.id}`)
      .set("Authorization", actor.authHeader)
      .expect(200);

    const hidden = await request(app)
      .get(`${API_PREFIX}/orders/${order.body.data.order.id}`)
      .set("Authorization", actor.authHeader);

    expect(hidden.status).toBe(404);
  });

  it("should restore a soft-deleted order and table state according to service rules", async () => {
    const actor = await loginAs("MANAGER");
    const fixtures = await createRestaurantFixtures();

    const order = await request(app)
      .post(`${API_PREFIX}/orders`)
      .set("Authorization", actor.authHeader)
      .send({
        orderType: "DINE_IN",
        tableId: fixtures.tableC.id,
        customerId: fixtures.customer.id,
        items: buildOrderItems(fixtures.regularVariant.id, [fixtures.spicyMayo.id]),
      })
      .expect(201);

    await request(app)
      .delete(`${API_PREFIX}/orders/${order.body.data.order.id}`)
      .set("Authorization", actor.authHeader)
      .expect(200);

    const restored = await request(app)
      .patch(`${API_PREFIX}/orders/${order.body.data.order.id}/restore`)
      .set("Authorization", actor.authHeader)
      .expect(200);

    expect(restored.body.data.order.deletedAt).toBeNull();
    const table = await prisma.diningTable.findUnique({ where: { id: fixtures.tableC.id } });
    expect(table?.status).toBe("OCCUPIED");
  });

  it("should not leave partial data when createOrder fails due to invalid modifier", async () => {
    const actor = await loginAs("WAITER");
    const fixtures = await createRestaurantFixtures();

    const response = await request(app)
      .post(`${API_PREFIX}/orders`)
      .set("Authorization", actor.authHeader)
      .send({
        orderType: "DINE_IN",
        tableId: fixtures.tableA.id,
        customerId: fixtures.customer.id,
        items: buildOrderItems(fixtures.regularVariant.id, ["bad_modifier_id"]),
      });

    expect(response.status).toBe(404);
    expect(await prisma.order.count()).toBe(0);
    expect(await prisma.orderItem.count()).toBe(0);
    expect(await prisma.orderItemModifier.count()).toBe(0);
    const table = await prisma.diningTable.findUnique({ where: { id: fixtures.tableA.id } });
    expect(table?.status).toBe("AVAILABLE");
  });

  it("should reject invalid status transitions even when the actor is authorized for that target status", async () => {
    const cashier = await loginAs("CASHIER");
    const fixtures = await createRestaurantFixtures();

    const createResp = await request(app)
      .post(`${API_PREFIX}/orders`)
      .set("Authorization", cashier.authHeader)
      .send({
        orderType: "TAKEAWAY",
        customerId: fixtures.customer.id,
        items: buildOrderItems(fixtures.regularVariant.id, [fixtures.spicyMayo.id]),
      });

    expect(createResp.status).toBe(201);

    const createOrder = createResp.body.data.order;

    const forbidList = await request(app)
      .get(`${API_PREFIX}/orders`)
      .set("Authorization", cashier.authHeader)
      .expect(200);

    expect(forbidList.body.data.data.length).toBeGreaterThanOrEqual(1);

    const statusUpdate = await request(app)
      .patch(`${API_PREFIX}/orders/${createOrder.id}/status`)
      .set("Authorization", cashier.authHeader)
      .send({ status: "PAID" });

    expect(statusUpdate.status).toBe(400);
    expect(statusUpdate.body.message).toContain("Validation");
  });

  it("should return 404 for a non-existent order id", async () => {
    const actor = await loginAs("ADMIN");

    await request(app)
      .get(`${API_PREFIX}/orders/non-existent-order-id`)
      .set("Authorization", actor.authHeader)
      .expect(404);
  });

  it("should isolate orders and not leak data between records", async () => {
    const actor = await loginAs("ADMIN");
    const fixtures = await createRestaurantFixtures();

    const orderA = await request(app)
      .post(`${API_PREFIX}/orders`)
      .set("Authorization", actor.authHeader)
      .send({
        orderType: "TAKEAWAY",
        customerId: fixtures.customer.id,
        items: buildOrderItems(fixtures.regularVariant.id, [fixtures.spicyMayo.id]),
      })
      .expect(201);

    const orderB = await request(app)
      .post(`${API_PREFIX}/orders`)
      .set("Authorization", actor.authHeader)
      .send({
        orderType: "TAKEAWAY",
        customerId: fixtures.customer.id,
        items: buildOrderItems(fixtures.mediumVariant.id, [fixtures.classicMayo.id]),
      })
      .expect(201);

    await request(app)
      .patch(`${API_PREFIX}/orders/${orderA.body.data.order.id}`)
      .set("Authorization", actor.authHeader)
      .send({
        items: [
          {
            variantId: fixtures.largeVariant.id,
            quantity: 1,
            modifierIds: [fixtures.mintMayo.id],
          },
        ],
      })
      .expect(200);

    const updatedOrderB = await request(app)
      .get(`${API_PREFIX}/orders/${orderB.body.data.order.id}`)
      .set("Authorization", actor.authHeader)
      .expect(200);

    expect(updatedOrderB.body.data.order.items[0].variantId).toBe(fixtures.mediumVariant.id);
  });
});
