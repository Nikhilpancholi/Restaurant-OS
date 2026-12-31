import jwt from "jsonwebtoken";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import app from "../../src/app";
import { Prisma } from "../../src/generated/prisma/client";

vi.mock("dotenv", () => ({ default: { config: () => ({}) } }));
const prisma = vi.hoisted(() => ({
  employee: { findUnique: vi.fn() },
  discount: { findMany: vi.fn(), findUnique: vi.fn() },
  order: { findUnique: vi.fn() },
  invoice: { findUnique: vi.fn(), findFirst: vi.fn() },
  $queryRaw: vi.fn(),
  $transaction: vi.fn(),
}));
vi.mock("../../src/config/prisma", () => ({ prisma }));

const endpoint = "/api/v1/billing/discounts";
const now = new Date("2026-12-31T12:00:00Z");
const past = new Date(now.getTime() - 1);
const future = new Date(now.getTime() + 1);
const flat = {
  id: "flat", name: "Lunch", type: "FLAT", value: new Prisma.Decimal("12.50"),
  validFrom: null, validTo: null,
};
const percentage = {
  id: "pct", name: "Special", type: "PERCENTAGE", value: new Prisma.Decimal(100),
  validFrom: now, validTo: now,
};

function authorize(role: string, isActive = true) {
  prisma.employee.findUnique.mockResolvedValueOnce({ id: "actor", role: { name: role }, isActive });
  const token = jwt.sign({ employeeId: "actor", role: "ADMIN" }, process.env.JWT_ACCESS_SECRET!);
  return "Bearer " + token;
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(now);
});
afterEach(() => { vi.useRealTimers(); });

describe("GET /billing/discounts", () => {
  it.each(["ADMIN", "MANAGER"])("returns only public fields for %s", async (role) => {
    prisma.discount.findMany.mockResolvedValue([flat, percentage]);
    const response = await request(app).get(endpoint).set("Authorization", authorize(role)).expect(200);
    expect(prisma.discount.findMany).toHaveBeenCalledWith({
      where: { isActive: true, deletedAt: null },
      select: { id: true, name: true, type: true, value: true, validFrom: true, validTo: true },
      orderBy: [{ name: "asc" }, { id: "asc" }],
    });
    expect(response.body).toEqual({
      success: true,
      message: "Discounts fetched successfully",
      data: { discounts: [
        { id: "flat", name: "Lunch", type: "FLAT", value: "12.5" },
        { id: "pct", name: "Special", type: "PERCENTAGE", value: "100" },
      ] },
    });
    expect(prisma.invoice.findUnique).not.toHaveBeenCalled();
  });

  it("omits expired, future and invalid amounts while allowing zero and open bounds", async () => {
    prisma.discount.findMany.mockResolvedValue([
      { ...flat, validTo: past },
      { ...flat, validFrom: future },
      { ...flat, value: new Prisma.Decimal("-0.01") },
      { ...percentage, value: new Prisma.Decimal(-1) },
      { ...percentage, value: new Prisma.Decimal("100.01") },
      { ...flat, validFrom: past, value: new Prisma.Decimal(0) },
      { ...percentage, validFrom: null, validTo: future, value: new Prisma.Decimal(0) },
    ]);
    const response = await request(app).get(endpoint).set("Authorization", authorize("ADMIN")).expect(200);
    expect(response.body.data.discounts).toEqual([
      { id: "flat", name: "Lunch", type: "FLAT", value: "0" },
      { id: "pct", name: "Special", type: "PERCENTAGE", value: "0" },
    ]);
  });

  it("returns an empty array when none qualify", async () => {
    prisma.discount.findMany.mockResolvedValue([]);
    const response = await request(app).get(endpoint).set("Authorization", authorize("ADMIN")).expect(200);
    expect(response.body.data).toEqual({ discounts: [] });
  });

  it.each(["CASHIER", "WAITER", "CHEF"])("denies %s even with an old ADMIN claim", async (role) => {
    await request(app).get(endpoint).set("Authorization", authorize(role)).expect(403);
    expect(prisma.discount.findMany).not.toHaveBeenCalled();
  });

  it("rejects missing credentials, invalid tokens and inactive employees", async () => {
    await request(app).get(endpoint).expect(401);
    await request(app).get(endpoint).set("Authorization", "Bearer invalid").expect(401);
    await request(app).get(endpoint).set("Authorization", authorize("ADMIN", false)).expect(401);
    expect(prisma.discount.findMany).not.toHaveBeenCalled();
  });

  it("rejects attempts to override the active filter", async () => {
    await request(app).get(endpoint).query({ isActive: false })
      .set("Authorization", authorize("ADMIN")).expect(400);
    expect(prisma.discount.findMany).not.toHaveBeenCalled();
  });
});

describe("invoice discount revalidation", () => {
  it.each([
    [{ ...flat, validFrom: future }, "Discount is not yet valid"],
    [{ ...flat, validTo: past }, "Discount has expired"],
    [{ ...percentage, value: new Prisma.Decimal(101) }, "Invalid percentage discount"],
    [{ ...flat, value: new Prisma.Decimal(-1) }, "Invalid flat discount"],
    [flat, "Discount cannot exceed subtotal"],
  ] as const)("rejects %s with %s", async (discount, message) => {
    prisma.$transaction.mockImplementation((run) => run(prisma));
    prisma.order.findUnique.mockResolvedValue({
      id: "order", status: "COMPLETED", deletedAt: null,
      items: [{ price: "10", quantity: 1, modifiers: [], variant: { menuItem: { name: "Soup" } } }],
    });
    prisma.invoice.findFirst.mockResolvedValue(null);
    prisma.discount.findUnique.mockResolvedValue(discount);
    const response = await request(app).post("/api/v1/billing")
      .set("Authorization", authorize("MANAGER"))
      .send({ orderId: "order", discountId: discount.id, discountReason: "Lunch" }).expect(409);
    expect(response.body.message).toBe(message);
  });
});
