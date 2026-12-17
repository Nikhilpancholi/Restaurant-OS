import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import app from "../src/app";
import { env } from "../src/config";
import { prisma } from "../src/config/prisma";

const tokenFor = (employeeId: string, role: string) =>
  jwt.sign({ employeeId, role }, env.JWT_ACCESS_SECRET);

async function resetDatabase() {
  await prisma.$transaction([
    prisma.payment.deleteMany(),
    prisma.invoiceItem.deleteMany(),
    prisma.invoice.deleteMany(),
    prisma.kitchenTicketItem.deleteMany(),
    prisma.kitchenTicket.deleteMany(),
    prisma.orderItemModifier.deleteMany(),
    prisma.orderItem.deleteMany(),
    prisma.order.deleteMany(),
    prisma.employee.deleteMany(),
    prisma.role.deleteMany(),
    prisma.menuVariant.deleteMany(),
    prisma.menuItem.deleteMany(),
    prisma.menuCategory.deleteMany(),
  ]);
}

async function createFixture() {
  const [chefRole, waiterRole] = await Promise.all([
    prisma.role.create({ data: { name: "CHEF" } }),
    prisma.role.create({ data: { name: "WAITER" } }),
  ]);
  const password = await bcrypt.hash("Password123!", 10);
  const chef = await prisma.employee.create({
    data: { name: "Chef", email: "chef@test.local", password, roleId: chefRole.id },
  });
  const waiter = await prisma.employee.create({
    data: { name: "Waiter", email: "waiter@test.local", password, roleId: waiterRole.id },
  });
  const category = await prisma.menuCategory.create({ data: { name: "Kitchen Test" } });
  const menuItem = await prisma.menuItem.create({
    data: { name: "Kitchen Dish", categoryId: category.id },
  });
  const variant = await prisma.menuVariant.create({
    data: { name: "Standard", price: 12, menuItemId: menuItem.id },
  });
  const order = await prisma.order.create({
    data: {
      employeeId: chef.id,
      orderType: "TAKEAWAY",
      items: { create: [{ variantId: variant.id, quantity: 2, price: 12 }] },
    },
    include: { items: true },
  });
  const ticket = await prisma.kitchenTicket.create({
    data: { orderId: order.id, items: { create: [{ orderItemId: order.items[0].id }] } },
  });

  return {
    ticket,
    ticketItemId: (await prisma.kitchenTicketItem.findFirstOrThrow({ where: { kitchenTicketId: ticket.id } })).id,
    chefToken: tokenFor(chef.id, "CHEF"),
    waiterToken: tokenFor(waiter.id, "WAITER"),
  };
}

describe("Kitchen E2E integration", () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  afterAll(async () => {
    await resetDatabase();
    await prisma.$disconnect();
  });

  it("rejects unauthenticated queue access", async () => {
    await request(app).get("/api/v1/kitchen/tickets").expect(401);
  });

  it("allows chefs to list the queue with order item details", async () => {
    const fixture = await createFixture();
    const response = await request(app)
      .get("/api/v1/kitchen/tickets?status=PENDING")
      .set("Authorization", `Bearer ${fixture.chefToken}`)
      .expect(200);

    expect(response.body.data.data).toHaveLength(1);
    expect(response.body.data.data[0].id).toBe(fixture.ticket.id);
    expect(response.body.data.data[0].items[0].orderItem.quantity).toBe(2);
    expect(response.body.data.data[0].items[0].orderItem.variant.menuItem.name).toBe("Kitchen Dish");
  });

  it("enforces the preparation lifecycle and synchronizes the order", async () => {
    const fixture = await createFixture();
    await request(app)
      .patch(`/api/v1/kitchen/tickets/${fixture.ticket.id}/status`)
      .set("Authorization", `Bearer ${fixture.chefToken}`)
      .send({ status: "PREPARING" })
      .expect(200);

    await request(app)
      .patch(`/api/v1/kitchen/tickets/${fixture.ticket.id}/items/${fixture.ticketItemId}/status`)
      .set("Authorization", `Bearer ${fixture.chefToken}`)
      .send({ status: "READY" })
      .expect(200);

    const order = await prisma.order.findUniqueOrThrow({ where: { id: fixture.ticket.orderId } });
    const items = await prisma.kitchenTicketItem.findMany({ where: { kitchenTicketId: fixture.ticket.id } });
    expect(order.status).toBe("READY");
    expect(items[0].status).toBe("READY");
  });

  it("rejects invalid transitions and unauthorized roles", async () => {
    const fixture = await createFixture();
    await request(app)
      .patch(`/api/v1/kitchen/tickets/${fixture.ticket.id}/status`)
      .set("Authorization", `Bearer ${fixture.waiterToken}`)
      .send({ status: "PREPARING" })
      .expect(403);

    await request(app)
      .patch(`/api/v1/kitchen/tickets/${fixture.ticket.id}/status`)
      .set("Authorization", `Bearer ${fixture.chefToken}`)
      .send({ status: "READY" })
      .expect(400);
  });
});
