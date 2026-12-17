import bcrypt from "bcrypt";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import app from "../src/app";
import { prisma } from "../src/config/prisma";

const API = "/api/v1";
let token = "";
let unitId = "";
let ingredientId = "";
let supplierId = "";
let menuItemId = "";
let recipeId = "";
const purchaseOrderIds: string[] = [];
let employeeId = "";
let categoryId = "";

const auth = () => ({ Authorization: `Bearer ${token}` });

beforeAll(async () => {
  const role = await prisma.role.upsert({ where: { name: "ADMIN" }, update: {}, create: { name: "ADMIN" } });
  const email = `inventory.${Date.now()}@example.com`;
  const employee = await prisma.employee.create({ data: { name: "Inventory Admin", email, password: await bcrypt.hash("Password123!", 10), roleId: role.id, isActive: true } });
  employeeId = employee.id;
  const login = await request(app).post(`${API}/auth/login`).send({ email, password: "Password123!" }).expect(200);
  token = login.body.data.accessToken;
  const category = await prisma.menuCategory.create({ data: { name: `Inventory Category ${Date.now()}`, displayOrder: 1, isActive: true } });
  categoryId = category.id;
  const item = await prisma.menuItem.create({ data: { categoryId: category.id, name: `Inventory Item ${Date.now()}`, isAvailable: true } });
  menuItemId = item.id;
});

afterAll(async () => {
  for (const purchaseOrderId of purchaseOrderIds) {
    await prisma.purchaseOrderItem.deleteMany({ where: { purchaseOrderId } });
    await prisma.purchaseOrder.delete({ where: { id: purchaseOrderId } }).catch(() => undefined);
  }
  if (ingredientId) { const stock = await prisma.stock.findUnique({ where: { ingredientId } }); if (stock) await prisma.stockTransaction.deleteMany({ where: { stockId: stock.id } }); await prisma.stock.deleteMany({ where: { ingredientId } }); }
  if (recipeId) await prisma.recipeItem.deleteMany({ where: { recipeId } });
  if (recipeId) await prisma.recipe.delete({ where: { id: recipeId } }).catch(() => undefined);
  if (supplierId) await prisma.supplier.delete({ where: { id: supplierId } }).catch(() => undefined);
  if (ingredientId) await prisma.ingredient.delete({ where: { id: ingredientId } }).catch(() => undefined);
  if (unitId) await prisma.unit.delete({ where: { id: unitId } }).catch(() => undefined);
  if (menuItemId) await prisma.menuItem.delete({ where: { id: menuItemId } }).catch(() => undefined);
  if (categoryId) await prisma.menuCategory.delete({ where: { id: categoryId } }).catch(() => undefined);
  if (employeeId) await prisma.refreshToken.deleteMany({ where: { employeeId } });
  if (employeeId) await prisma.employee.delete({ where: { id: employeeId } }).catch(() => undefined);
});

describe("Inventory V1", () => {
  it("rejects unauthenticated requests", async () => {
    await request(app).get(`${API}/inventory/units`).expect(401);
  });

  it("creates, lists, and updates units", async () => {
    const created = await request(app).post(`${API}/inventory/units`).set(auth()).send({ name: `Kilogram ${Date.now()}`, abbreviation: "kg" }).expect(201);
    unitId = created.body.data.unit.id;
    await request(app).get(`${API}/inventory/units`).set(auth()).expect(200);
    await request(app).patch(`${API}/inventory/units/${unitId}`).set(auth()).send({ abbreviation: "kgs" }).expect(200);
  });

  it("creates ingredients and suppliers and rejects invalid references", async () => {
    const supplier = await request(app).post(`${API}/inventory/suppliers`).set(auth()).send({ name: `Supplier ${Date.now()}`, email: "supplier@example.com" }).expect(201);
    supplierId = supplier.body.data.supplier.id;
    const ingredient = await request(app).post(`${API}/inventory/ingredients`).set(auth()).send({ name: `Flour ${Date.now()}`, unitId, reorderLevel: 5, costPerUnit: "2.50" }).expect(201);
    ingredientId = ingredient.body.data.ingredient.id;
    await request(app).post(`${API}/inventory/ingredients`).set(auth()).send({ name: "Invalid", unitId: "missing", costPerUnit: 1 }).expect(404);
    await request(app).get(`${API}/inventory/ingredients?page=1&limit=10`).set(auth()).expect(200);
  });

  it("records adjustments and wastage without allowing negative stock", async () => {
    await request(app).post(`${API}/inventory/stock/${ingredientId}/adjustments`).set(auth()).send({ quantity: 10, reason: "Opening count", notes: "Audit" }).expect(200);
    const negative = await request(app).post(`${API}/inventory/stock/${ingredientId}/adjustments`).set(auth()).send({ quantity: -3, reason: "Count correction" }).expect(200);
    expect(Number(negative.body.data.stock.quantityAvailable)).toBe(7);
    await request(app).post(`${API}/inventory/stock/${ingredientId}/wastage`).set(auth()).send({ quantity: 2, reason: "Spoiled" }).expect(200);
    await request(app).post(`${API}/inventory/stock/${ingredientId}/wastage`).set(auth()).send({ quantity: 100, reason: "Spoiled" }).expect(400);
    await request(app).post(`${API}/inventory/stock/${ingredientId}/usage`).set(auth()).send({ quantity: 1, notes: "Future consumption primitive" }).expect(200);
    const transactions = await request(app).get(`${API}/inventory/transactions?ingredientId=${ingredientId}`).set(auth()).expect(200);
    expect(transactions.body.data.data.length).toBe(4);
  });

  it("creates recipes transactionally with active ingredients", async () => {
    const response = await request(app).post(`${API}/inventory/recipes`).set(auth()).send({ menuItemId, name: "Flour recipe", yieldQuantity: 1, items: [{ ingredientId, quantityRequired: 0.5 }] }).expect(201);
    recipeId = response.body.data.recipe.id;
    await request(app).get(`${API}/inventory/recipes/${recipeId}`).set(auth()).expect(200);
    await request(app).patch(`${API}/inventory/recipes/${recipeId}`).set(auth()).send({ items: [{ ingredientId, quantityRequired: 0.75 }] }).expect(200);
  });

  it("receives an ordered purchase exactly once and creates purchase transactions", async () => {
    const response = await request(app).post(`${API}/inventory/purchase-orders`).set(auth()).send({ supplierId, items: [{ ingredientId, quantity: 4, unitPrice: "3.00" }] }).expect(201);
    const purchaseOrderId = response.body.data.purchaseOrder.id;
    purchaseOrderIds.push(purchaseOrderId);
    await request(app).patch(`${API}/inventory/purchase-orders/${purchaseOrderId}/status`).set(auth()).send({ status: "ORDERED" }).expect(200);
    const received = await request(app).post(`${API}/inventory/purchase-orders/${purchaseOrderId}/receive`).set(auth()).expect(200);
    expect(received.body.data.purchaseOrder.status).toBe("RECEIVED");
    await request(app).post(`${API}/inventory/purchase-orders/${purchaseOrderId}/receive`).set(auth()).expect(409);
    const stock = await prisma.stock.findUniqueOrThrow({ where: { ingredientId } });
    expect(Number(stock.quantityAvailable.toString())).toBe(8);

    const concurrentResponse = await request(app).post(`${API}/inventory/purchase-orders`).set(auth()).send({ supplierId, items: [{ ingredientId, quantity: 4, unitPrice: "3.00" }] }).expect(201);
    const concurrentPurchaseOrderId = concurrentResponse.body.data.purchaseOrder.id;
    purchaseOrderIds.push(concurrentPurchaseOrderId);
    await request(app).patch(`${API}/inventory/purchase-orders/${concurrentPurchaseOrderId}/status`).set(auth()).send({ status: "ORDERED" }).expect(200);

    const results = await Promise.all([
      request(app).post(`${API}/inventory/purchase-orders/${concurrentPurchaseOrderId}/receive`).set(auth()),
      request(app).post(`${API}/inventory/purchase-orders/${concurrentPurchaseOrderId}/receive`).set(auth()),
    ]);
    expect(results.map((result) => result.status).sort()).toEqual([200, 409]);

    const finalStock = await prisma.stock.findUniqueOrThrow({ where: { ingredientId } });
    expect(Number(finalStock.quantityAvailable.toString())).toBe(12);
    expect(await prisma.stockTransaction.count({ where: { stockId: finalStock.id, type: "PURCHASE", referenceId: concurrentPurchaseOrderId } })).toBe(1);
  });
});
