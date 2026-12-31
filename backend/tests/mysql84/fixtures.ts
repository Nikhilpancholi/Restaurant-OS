import { randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";
import request from "supertest";
import { beforeAll } from "vitest";
import app from "../../src/app";
import { env } from "../../src/config/env";
import { prisma as db } from "../../src/config/prisma";
import type { OrderStatus } from "../../src/generated/prisma/enums";

export const tag = randomUUID().slice(0, 10);
const tokens: Record<string, string> = {};
export const ids = { admin: "", item: "", category: "", variant: "", group: "", modifier: "" };

beforeAll(async () => {
  if (process.env.ROS_E2_SUITE !== "combined" || env.DB_NAME !== "rose1test" ||
      env.DB_PORT !== 34851 || env.DB_HOST !== "127.0.0.1") throw Error("E.2 only");
  for (const name of ["ADMIN", "MANAGER", "CHEF", "CASHIER", "WAITER"]) {
    const role = await db.role.upsert({ where: { name }, update: {}, create: { name } });
    const employee = await db.employee.create({ data: {
      roleId: role.id, name, email: name + tag + "@example.invalid", password: "disabled",
    } });
    tokens[name] = jwt.sign({ employeeId: employee.id, role: name }, env.JWT_ACCESS_SECRET);
    if (name === "ADMIN") ids.admin = employee.id;
  }
  ids.category = (await db.menuCategory.create({ data: { name: tag } })).id;
  ids.item = (await db.menuItem.create({ data: { categoryId: ids.category, name: tag } })).id;
  ids.variant = (await db.menuVariant.create({ data: { menuItemId: ids.item, name: tag, price: 100 } })).id;
  ids.group = (await db.modifierGroup.create({ data: { menuItemId: ids.item, name: tag } })).id;
  ids.modifier = (await db.modifier.create({ data: { modifierGroupId: ids.group, name: tag, priceAdjustment: 7 } })).id;
});

export function api(path: string, role = "ADMIN", method: "get" | "post" | "patch" | "delete" = "get") {
  const req = request(app)[method]("/api/v1/" + path);
  return role ? req.set("Authorization", "Bearer " + tokens[role]) : req;
}

export async function table() {
  return db.diningTable.create({ data: { tableNumber: randomUUID(), capacity: 4, status: "OCCUPIED" } });
}

export function order(status: OrderStatus = "COMPLETED", tableId?: string) {
  return db.order.create({ data: {
    orderType: tableId ? "DINE_IN" : "TAKEAWAY", tableId, employeeId: ids.admin, status, totalAmount: 100,
    items: { create: [{ variantId: ids.variant, quantity: 1, price: 100 }] },
  }, include: { items: true } });
}
