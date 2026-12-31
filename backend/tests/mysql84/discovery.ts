import { beforeAll, describe, expect, it } from "vitest";
import { prisma as db } from "../../src/config/prisma";
import { api, ids, order, tag } from "./fixtures";

describe("Deleted discovery", () => {
  const paths = ["customers", "dining-tables", "menu/categories", "menu/items", "variants",
    "modifier-groups", "modifiers", "orders", "inventory/ingredients", "inventory/suppliers"];
  const targets = new Map<string, string>();
  const path = (key: string) => key === "modifiers" ? "menu/modifier-groups/" + ids.group + "/modifiers"
    : ["variants", "modifier-groups"].includes(key) ? "menu/items/" + ids.item + "/" + key : key;
  const deletedAt = new Date();
  let otherItem: string, otherGroup: string, deletedGroup: string;

  beforeAll(async () => {
    const info = { name: tag + "deleted", deletedAt };
    const unit = await db.unit.create({ data: { name: tag + "u", abbreviation: tag + "u" } });
    const o = await order("PENDING");
    const rows = await Promise.all([
      db.customer.create({ data: { ...info, email: tag + "@example.invalid" } }),
      db.diningTable.create({ data: { tableNumber: info.name, capacity: 4, deletedAt } }),
      db.menuCategory.create({ data: info }),
      db.menuItem.create({ data: { ...info, categoryId: ids.category } }),
      db.menuVariant.create({ data: { ...info, price: 10, menuItemId: ids.item } }),
      db.modifierGroup.create({ data: { ...info, menuItemId: ids.item } }),
      db.modifier.create({ data: { ...info, modifierGroupId: ids.group } }),
      db.order.update({ where: { id: o.id }, data: { deletedAt } }),
      db.ingredient.create({ data: { ...info, costPerUnit: 12, unitId: unit.id } }),
      db.supplier.create({ data: { ...info, phone: "5550199" } }),
    ]);
    rows.forEach((row, i) => targets.set(paths[i], row.id));
    deletedGroup = rows[5].id;
    otherItem = (await db.menuItem.create({ data: { name: tag + "other", categoryId: ids.category } })).id;
    otherGroup = (await db.modifierGroup.create({ data: { name: tag, menuItemId: otherItem } })).id;
    await db.menuVariant.create({ data: { ...info, price: 11, menuItemId: otherItem } });
    await db.modifierGroup.create({ data: { ...info, menuItemId: otherItem } });
    await db.modifier.create({ data: { ...info, modifierGroupId: otherGroup } });
  });

  it.each(paths)("%s scopes deleted results, pagination, active lists and access", async key => {
    const id = targets.get(key)!;
    const endpoint = path(key) + "/deleted";
    const search = key === "orders" ? id : tag + "deleted";
    const url = endpoint + "?limit=1&search=" + search;
    await api(url, "").expect(401);
    for (const role of ["CHEF", "WAITER", "CASHIER"]) await api(url, role).expect(403);
    for (const role of ["ADMIN", "MANAGER"]) {
      const { body: { data } } = await api(url, role).expect(200);
      expect(data.pagination ?? data.meta).toMatchObject({ page: 1, limit: 1, total: 1, totalPages: 1 });
      expect(data.data).toMatchObject([{ id, deletedAt: expect.any(String) }]);
      for (const field of ["phone", "email", "loyaltyPoints", "totalAmount", "customer", "employee", "costPerUnit", "stock"])
        expect(data.data[0]).not.toHaveProperty(field);
    }
    expect((await api(url + "&page=2").expect(200)).body.data.data).toEqual([]);
    const active = (await api(path(key) + "?limit=100").expect(200)).body.data.data;
    expect(Array.isArray(active)).toBe(true);
    expect(active.some((row: { id: string }) => row.id === id)).toBe(false);
  });

  it("rejects deleted ancestors, including a category above a live item", async () => {
    await api("menu/modifier-groups/" + deletedGroup + "/modifiers/deleted").expect(404);
    for (const resource of ["variants", "modifier-groups"]) {
      await api("menu/items/" + targets.get("menu/items") + "/" + resource + "/deleted").expect(409);
    }
    const where = { id: ids.category };
    await db.menuCategory.update({ where, data: { deletedAt } });
    try {
      for (const key of ["variants", "modifier-groups", "modifiers"]) await api(path(key) + "/deleted").expect(409);
      const items = await api("menu/items/deleted?categoryId=" + ids.category).expect(200);
      expect(items.body.data.data).toMatchObject([{ id: targets.get("menu/items") }]);
    } finally { await db.menuCategory.update({ where, data: { deletedAt: null } }); }
  });
});
