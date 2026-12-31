import express, { type NextFunction, type Request, type Response } from "express";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

const inventoryService = vi.hoisted(() => ({
  listDeletedRecipes: vi.fn(),
  restoreRecipe: vi.fn(),
}));

vi.mock("../../src/modules/inventory/inventory.service", () => ({
  inventoryService,
}));
vi.mock("../../src/middlewares/auth.middleware", () => ({
  requireAuth: (_req: Request, _res: Response, next: NextFunction) => next(),
}));

import { errorHandler } from "../../src/middlewares/error.middleware";
import inventoryRoutes from "../../src/modules/inventory/inventory.routes";

const manager = {
  id: "manager",
  name: "Inventory Manager",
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
app.use("/api/v1/inventory", inventoryRoutes);
app.use(errorHandler);

beforeEach(() => {
  vi.clearAllMocks();
  inventoryService.listDeletedRecipes.mockResolvedValue({
    data: [{ id: "deleted-recipe" }],
    meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
  });
  inventoryService.restoreRecipe.mockResolvedValue({
    id: "deleted-recipe",
    deletedAt: null,
    items: [{ ingredientId: "ingredient-1" }],
  });
});

describe("recipe recovery API", () => {
  it("discovers deleted recipe IDs through the protected route", async () => {
    const response = await request(app)
      .get("/api/v1/inventory/recipes/deleted?page=2&limit=5&search=House")
      .expect(200);

    expect(inventoryService.listDeletedRecipes).toHaveBeenCalledWith(manager, {
      page: 2,
      limit: 5,
      search: "House",
    });
    expect(response.body.data.data[0].id).toBe("deleted-recipe");
  });

  it("restores a recipe by ID with the standard response envelope", async () => {
    const response = await request(app)
      .patch("/api/v1/inventory/recipes/deleted-recipe/restore")
      .expect(200);

    expect(inventoryService.restoreRecipe).toHaveBeenCalledWith(manager, "deleted-recipe");
    expect(response.body).toMatchObject({
      success: true,
      data: { recipe: { id: "deleted-recipe", deletedAt: null } },
    });
  });

  it("rejects unexpected restore request bodies", async () => {
    await request(app)
      .patch("/api/v1/inventory/recipes/deleted-recipe/restore")
      .send({ menuItemId: "client-controlled" })
      .expect(400);

    expect(inventoryService.restoreRecipe).not.toHaveBeenCalled();
  });
});
