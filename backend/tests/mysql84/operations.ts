import { expect, it } from "vitest";
import { prisma as db } from "../../src/config/prisma";
import { api, ids, order, table, tag } from "./fixtures";

it("limits assignable roles to active roles and hides ADMIN from managers", async () => {
  await db.role.create({ data: { name: tag, deletedAt: new Date() } });
  for (const actor of ["ADMIN", "MANAGER"]) {
    const res = await api("employees/assignable-roles", actor).expect(200);
    const names = res.body.data.roles.map((r: { name: string }) => r.name);
    expect(names).toEqual(["ADMIN", "CASHIER", "CHEF", "MANAGER", "WAITER"]
      .filter(name => actor === "ADMIN" || name !== "ADMIN"));
  }
  await api("employees/assignable-roles", "WAITER").expect(403);
  await api("employees/assignable-roles", "").expect(401);
});

it("keeps COMPLETED occupied, blocks manual PAID and lists settled orders", async () => {
  const t = await table();
  const o = await order("PENDING", t.id);
  const move = (status: string) => api("orders/" + o.id + "/status", "ADMIN", "patch").send({ status });
  for (const status of ["ACCEPTED", "PREPARING", "READY", "SERVED", "COMPLETED"]) await move(status).expect(200);
  await move("PAID").expect(400);
  expect((await db.diningTable.findUniqueOrThrow({ where: { id: t.id } })).status).toBe("OCCUPIED");
  const paid = await order("PAID", t.id);
  const r = await api("orders?status=PAID&tableId=" + t.id).expect(200);
  expect(r.body.data.data).toMatchObject([{ id: paid.id, status: "PAID" }]);
});

it.each(["cancel", "delete"])("%s releases only after the last active order", async action => {
  const t = await table();
  await order("PAID", t.id);
  await order("CANCELLED", t.id);
  const a = await order("PENDING", t.id);
  const b = await order("PENDING", t.id);
  const release = (id: string) => action === "cancel"
    ? api("orders/" + id + "/status", "MANAGER", "patch").send({ status: "CANCELLED" })
    : api("orders/" + id, "MANAGER", "delete");
  await release(a.id).expect(200);
  expect((await db.diningTable.findUniqueOrThrow({ where: { id: t.id } })).status).toBe("OCCUPIED");
  await release(b.id).expect(200);
  expect((await db.diningTable.findUniqueOrThrow({ where: { id: t.id } })).status).toBe("AVAILABLE");
});

it("returns order-time modifier amounts and excludes served, deleted and terminal tickets", async () => {
  const t = await table();
  const tickets = [];
  for (const status of ["READY", "SERVED", "COMPLETED", "PAID", "CANCELLED", "PENDING", "PREPARING"] as const) {
    const o = await order(status, t.id);
    if (status === "PENDING") await db.order.update({ where: { id: o.id }, data: { deletedAt: new Date() } });
    await db.orderItemModifier.create({ data: {
      orderItemId: o.items[0].id, modifierId: ids.modifier, priceAdjustment: 3,
    } });
    tickets.push(await db.kitchenTicket.create({ data: {
      orderId: o.id, status: status === "PREPARING" ? "SERVED" : "READY",
      items: { create: { orderItemId: o.items[0].id } },
    } }));
  }
  for (const suffix of ["", "&status=READY", "&status=PENDING"]) {
    const r = await api("kitchen/tickets?tableId=" + t.id + suffix, "CHEF").expect(200);
    const expected = suffix === "&status=PENDING" ? 0 : 1;
    expect(r.body.data.pagination.total).toBe(expected);
    expect(r.body.data.data).toHaveLength(expected);
    if (expected) expect(r.body.data.data[0]).toMatchObject({ id: tickets[0].id, items: [{ orderItem: {
      modifiers: [{ modifierId: ids.modifier, priceAdjustment: "3", modifier: { id: ids.modifier, name: tag } }],
    } }] });
  }
  const detail = await api("kitchen/tickets/" + tickets[1].id, "CHEF").expect(200);
  expect(detail.body.data.ticket.items[0].orderItem.modifiers[0].modifierId).toBe(ids.modifier);
});

it("restores a recipe with both original links and blocks deleted dependencies", async () => {
  const unit = await db.unit.create({ data: { name: tag, abbreviation: tag } });
  const ingredients = await Promise.all([1, 2].map(n => db.ingredient.create({
    data: { name: tag + n, unitId: unit.id, costPerUnit: n },
  })));
  const recipe = await db.recipe.create({ data: { name: tag, menuItemId: ids.item,
    items: { create: ingredients.map((i, index) => ({ ingredientId: i.id, quantityRequired: index + 1.25 })) },
  } });
  const links = () => db.recipeItem.findMany({ where: { recipeId: recipe.id }, orderBy: { id: "asc" } });
  const before = await links();
  const path = "inventory/recipes/" + recipe.id;
  const restore = (actor = "MANAGER") => api(path + "/restore", actor, "patch");
  await api(path, "ADMIN", "delete").expect(200);
  expect(await links()).toEqual(before);
  await restore("CHEF").expect(403);
  const where = { id: ingredients[0].id };
  await db.ingredient.update({ where, data: { deletedAt: new Date() } });
  await restore().expect(409);
  await db.ingredient.update({ where, data: { deletedAt: null } });
  await db.menuItem.update({ where: { id: ids.item }, data: { deletedAt: new Date() } });
  try { await restore().expect(409); }
  finally { await db.menuItem.update({ where: { id: ids.item }, data: { deletedAt: null } }); }
  await restore().expect(200);
  expect((await db.recipe.findUniqueOrThrow({ where: { id: recipe.id } })).deletedAt).toBeNull();
  expect(await links()).toEqual(before);
  await restore().expect(409);
});
