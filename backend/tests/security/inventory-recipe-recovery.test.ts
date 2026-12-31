import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Prisma } from "../../src/generated/prisma/client";
import { inventoryService } from "../../src/modules/inventory/inventory.service";
import type { InventoryActor } from "../../src/modules/inventory/inventory.types";

const prisma = vi.hoisted(() => ({
  $transaction: vi.fn(),
}));
const repository = vi.hoisted(() => ({
  listDeletedRecipes: vi.fn(),
  findRecipeForRestore: vi.fn(),
  findRecipeByMenuItemId: vi.fn(),
  findMenuItem: vi.fn(),
  findIngredient: vi.fn(),
  createRecipe: vi.fn(),
  updateRecipe: vi.fn(),
}));

vi.mock("../../src/config/prisma", () => ({ prisma }));
vi.mock("../../src/modules/inventory/inventory.repository", () => ({
  inventoryRepository: repository,
}));

const tx = {
  recipeItem: {
    create: vi.fn(),
    deleteMany: vi.fn(),
  },
} as unknown as Prisma.TransactionClient;
const manager: InventoryActor = {
  id: "manager",
  name: "Inventory Manager",
  email: "manager@example.invalid",
  phone: null,
  isActive: true,
  role: { id: "role-manager", name: "MANAGER", description: null },
};
const chef: InventoryActor = {
  ...manager,
  id: "chef",
  role: { id: "role-chef", name: "CHEF", description: null },
};
const recipeItem = {
  id: "recipe-item",
  ingredientId: "ingredient",
  quantityRequired: "0.5",
  ingredient: { id: "ingredient", name: "Flour", deletedAt: null },
};
const deletedRecipe = {
  id: "recipe",
  menuItemId: "menu-item",
  name: "House Recipe",
  yieldQuantity: "1",
  deletedAt: new Date("2026-12-30T00:00:00Z"),
  items: [recipeItem],
};

beforeEach(() => {
  vi.resetAllMocks();
  prisma.$transaction.mockImplementation((operation: unknown) => {
    if (typeof operation !== "function") {
      throw new Error("Expected an interactive transaction");
    }
    return operation(tx);
  });
  repository.findRecipeForRestore.mockResolvedValue(deletedRecipe);
  repository.findMenuItem.mockResolvedValue({ id: "menu-item", deletedAt: null });
  repository.findIngredient.mockResolvedValue({ id: "ingredient", deletedAt: null });
  repository.listDeletedRecipes.mockResolvedValue([0, []]);
  repository.findRecipeByMenuItemId.mockResolvedValue(null);
  repository.updateRecipe.mockImplementation((_client, _id, data) =>
    Promise.resolve({ ...deletedRecipe, ...data, deletedAt: null })
  );
});

describe("recipe soft-delete recovery", () => {
  it("lists deleted recipes for authorized readers with pagination", async () => {
    repository.listDeletedRecipes.mockResolvedValue([1, [deletedRecipe]]);

    await expect(inventoryService.listDeletedRecipes(chef, {
      page: 2,
      limit: 5,
      search: "House",
    })).resolves.toMatchObject({
      data: [deletedRecipe],
      meta: { page: 2, limit: 5, total: 1, totalPages: 1 },
    });
    expect(repository.listDeletedRecipes).toHaveBeenCalledWith(
      prisma,
      2,
      5,
      "House"
    );
  });

  it("restores only the recipe row and preserves its retained recipe items", async () => {
    const restored = await inventoryService.restoreRecipe(manager, "recipe");

    expect(restored).toMatchObject({ id: "recipe", deletedAt: null, items: [recipeItem] });
    expect(repository.findRecipeForRestore).toHaveBeenCalledWith(tx, "recipe");
    expect(repository.findMenuItem).toHaveBeenCalledWith(tx, "menu-item");
    expect(repository.updateRecipe).toHaveBeenCalledWith(tx, "recipe", { deletedAt: null });
    expect(tx.recipeItem.create).not.toHaveBeenCalled();
    expect(tx.recipeItem.deleteMany).not.toHaveBeenCalled();
  });

  it("returns distinct errors for missing and already-active recipes", async () => {
    repository.findRecipeForRestore.mockResolvedValueOnce(null);
    await expect(inventoryService.restoreRecipe(manager, "missing"))
      .rejects.toMatchObject({ statusCode: 404, message: "Recipe not found" });

    repository.findRecipeForRestore.mockResolvedValueOnce({
      ...deletedRecipe,
      deletedAt: null,
    });
    await expect(inventoryService.restoreRecipe(manager, "recipe"))
      .rejects.toMatchObject({ statusCode: 409, message: "Recipe is already active" });
    expect(repository.updateRecipe).not.toHaveBeenCalled();
  });

  it("rejects restoration when the menu item or a retained ingredient is deleted", async () => {
    repository.findMenuItem.mockResolvedValueOnce({
      id: "menu-item",
      deletedAt: new Date(),
    });
    await expect(inventoryService.restoreRecipe(manager, "recipe"))
      .rejects.toMatchObject({
        statusCode: 409,
        message: "Cannot restore recipe while its menu item is deleted",
      });

    repository.findMenuItem.mockResolvedValueOnce({ id: "menu-item", deletedAt: null });
    repository.findRecipeForRestore.mockResolvedValueOnce({
      ...deletedRecipe,
      items: [{
        ...recipeItem,
        ingredient: { ...recipeItem.ingredient, deletedAt: new Date() },
      }],
    });
    await expect(inventoryService.restoreRecipe(manager, "recipe"))
      .rejects.toMatchObject({
        statusCode: 409,
        message: "Cannot restore recipe while one or more ingredients are deleted",
      });
    expect(repository.updateRecipe).not.toHaveBeenCalled();
  });

  it("restricts restore and deleted-recipe discovery to inventory RBAC", async () => {
    await expect(inventoryService.restoreRecipe(chef, "recipe"))
      .rejects.toMatchObject({ statusCode: 403 });
    await expect(inventoryService.listDeletedRecipes(chef, {
      page: 1,
      limit: 20,
    })).resolves.toMatchObject({ data: [] });
    expect(repository.findRecipeForRestore).not.toHaveBeenCalled();
  });

  it("directs recipe creation to restore when its menu item has a soft-deleted recipe", async () => {
    repository.findRecipeByMenuItemId.mockResolvedValue({
      id: "recipe",
      deletedAt: new Date(),
    });

    await expect(inventoryService.createRecipe(manager, {
      menuItemId: "menu-item",
      name: "House Recipe",
      yieldQuantity: 1,
      items: [{ ingredientId: "ingredient", quantityRequired: 0.5 }],
    })).rejects.toMatchObject({
      statusCode: 409,
      message: "A soft-deleted recipe already exists for this menu item; restore it instead",
    });
    expect(repository.createRecipe).not.toHaveBeenCalled();
  });
});
