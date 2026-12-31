import jwt from "jsonwebtoken";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

import app from "../../src/app";

vi.mock("dotenv", () => ({ default: { config: () => ({}) } }));
vi.mock("bcrypt", () => ({ default: { hash: async () => "test-hash" } }));

const prisma = vi.hoisted(() => ({
  employee: { findUnique: vi.fn(), create: vi.fn(), update: vi.fn() },
  role: { findMany: vi.fn(), findUnique: vi.fn() },
}));
vi.mock("../../src/config/prisma", () => ({ prisma }));

const employees = "/api/v1/employees";
const endpoint = employees + "/assignable-roles";
const admin = { id: "a", name: "ADMIN", description: null };
const manager = { id: "m", name: "MANAGER", description: "Management" };
const waiter = { id: "w", name: "WAITER", description: null };
const select = { id: true, name: true, description: true };
const target = { id: "target", role: waiter, isActive: true };

function authenticate(role: typeof admin | typeof manager, isActive = true) {
  prisma.employee.findUnique.mockResolvedValueOnce({ id: "actor", role, isActive });
  // A stale ADMIN claim must never override the employee's current role.
  const token = jwt.sign({ employeeId: "actor", role: "ADMIN" }, process.env.JWT_ACCESS_SECRET!);
  return "Bearer " + token;
}

beforeEach(() => {
  vi.resetAllMocks();
  prisma.role.findMany.mockResolvedValue([admin, manager, waiter]);
});

describe("assignable employee roles", () => {
  it.each([
    { actor: admin, roles: [admin, manager, waiter] },
    { actor: manager, roles: [manager, waiter] },
  ])("lists permitted roles for $actor.name", async ({ actor, roles }) => {
    const response = await request(app).get(endpoint)
      .set("Authorization", authenticate(actor)).expect(200);

    expect(prisma.role.findMany).toHaveBeenCalledWith({
      where: { deletedAt: null },
      orderBy: { name: "asc" },
      select,
    });
    expect(response.body).toEqual({
      success: true,
      message: "Assignable roles fetched successfully",
      data: { roles },
    });
  });

  it("returns an empty list when only ADMIN exists for a manager", async () => {
    prisma.role.findMany.mockResolvedValueOnce([admin]);
    const response = await request(app).get(endpoint)
      .set("Authorization", authenticate(manager)).expect(200);
    expect(response.body.data.roles).toEqual([]);
  });

  it("rejects missing and invalid credentials", async () => {
    await request(app).get(endpoint).expect(401);
    await request(app).get(endpoint).set("Authorization", "Bearer invalid").expect(401);
    expect(prisma.role.findMany).not.toHaveBeenCalled();
  });

  it("rejects inactive employees", async () => {
    await request(app).get(endpoint).set("Authorization", authenticate(admin, false)).expect(401);
    expect(prisma.role.findMany).not.toHaveBeenCalled();
  });

  it("forbids non-management employees", async () => {
    await request(app).get(endpoint).set("Authorization", authenticate(waiter)).expect(403);
    expect(prisma.role.findMany).not.toHaveBeenCalled();
  });
});

describe.each(["create", "update"] as const)("%s assignment checks", (operation) => {
  function submit(actor: typeof admin | typeof manager, roleId: string) {
    const authorization = authenticate(actor);
    if (operation === "update") {
      prisma.employee.findUnique.mockResolvedValueOnce(target);
      return request(app).patch(employees + "/target")
        .set("Authorization", authorization).send({ roleId });
    }
    prisma.employee.findUnique.mockResolvedValueOnce(null);
    return request(app).post(employees).set("Authorization", authorization)
      .send({ name: "Test", email: "test@example.com", password: "test-password", roleId });
  }

  it("rejects a soft-deleted role before writing", async () => {
    prisma.role.findUnique.mockResolvedValueOnce(null);
    await submit(admin, "deleted").expect(404);
    expect(prisma.role.findUnique).toHaveBeenCalledWith({
      where: { id: "deleted", deletedAt: null },
      select,
    });
    expect(prisma.employee[operation]).not.toHaveBeenCalled();
  });

  it("rejects a manager submitting ADMIN directly", async () => {
    prisma.role.findUnique.mockResolvedValueOnce(admin);
    await submit(manager, admin.id).expect(403);
    expect(prisma.employee[operation]).not.toHaveBeenCalled();
  });

  it.each([admin, manager])("allows $name to assign its own role to another employee", async (role) => {
    prisma.role.findUnique.mockResolvedValueOnce(role);
    prisma.employee[operation].mockResolvedValueOnce({ ...target, role });
    await submit(role, role.id).expect(operation === "create" ? 201 : 200);
    expect(prisma.employee[operation]).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ roleId: role.id }) })
    );
  });
});
