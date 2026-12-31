import type { Prisma } from "../../generated/prisma/client";
import type { PurchaseOrderStatus, StockTransactionType } from "../../generated/prisma/enums";
import { prisma } from "../../config/prisma";
import type { DbClient } from "./inventory.types";

const ingredientSelect = { id: true, unitId: true, name: true, reorderLevel: true, costPerUnit: true, createdAt: true, updatedAt: true, deletedAt: true, unit: { select: { id: true, name: true, abbreviation: true } } } satisfies Prisma.IngredientSelect;
const ingredientListSelect = { ...ingredientSelect, stock: { select: { quantityAvailable: true } } } satisfies Prisma.IngredientSelect;
const stockSelect = { id: true, ingredientId: true, quantityAvailable: true, lastUpdated: true, ingredient: { select: ingredientSelect } } satisfies Prisma.StockSelect;
const transactionSelect = { id: true, stockId: true, type: true, quantity: true, referenceType: true, referenceId: true, reason: true, notes: true, createdAt: true } satisfies Prisma.StockTransactionSelect;
const recipeSelect = { id: true, menuItemId: true, name: true, yieldQuantity: true, createdAt: true, updatedAt: true, deletedAt: true, items: { select: { id: true, ingredientId: true, quantityRequired: true, ingredient: { select: { id: true, name: true, unitId: true, deletedAt: true, unit: { select: { id: true, name: true, abbreviation: true } } } } } } } satisfies Prisma.RecipeSelect;
const purchaseSelect = {
  id: true,
  supplierId: true,
  orderDate: true,
  status: true,
  totalAmount: true,
  createdAt: true,
  updatedAt: true,
  supplier: { select: { id: true, name: true } },
  items: {
    select: {
      id: true,
      ingredientId: true,
      quantity: true,
      unitPrice: true,
      ingredient: { select: { id: true, name: true, unitId: true, unit: { select: { id: true, name: true, abbreviation: true } } } },
    },
  },
} satisfies Prisma.PurchaseOrderSelect;

const pageArgs = (page: number, limit: number) => ({ skip: (page - 1) * limit, take: limit });

export const inventoryRepository = {
  listUnits: (db: DbClient, page: number, limit: number, search?: string) => Promise.all([db.unit.count({ where: search ? { OR: [{ name: { contains: search } }, { abbreviation: { contains: search } }] } : undefined }), db.unit.findMany({ where: search ? { OR: [{ name: { contains: search } }, { abbreviation: { contains: search } }] } : undefined, orderBy: { name: "asc" }, ...pageArgs(page, limit) })]),
  findUnit: (db: DbClient, id: string) => db.unit.findUnique({ where: { id } }),
  findUnitByName: (db: DbClient, name: string) => db.unit.findFirst({ where: { name } }),
  findUnitByAbbreviation: (db: DbClient, abbreviation: string) => db.unit.findFirst({ where: { abbreviation } }),
  createUnit: (db: DbClient, data: Prisma.UnitCreateInput) => db.unit.create({ data }),
  updateUnit: (db: DbClient, id: string, data: Prisma.UnitUpdateInput) => db.unit.update({ where: { id }, data }),
  countUnitIngredients: (db: DbClient, id: string) => db.ingredient.count({ where: { unitId: id } }),
  deleteUnit: (db: DbClient, id: string) => db.unit.delete({ where: { id } }),

  listIngredients: async (db: DbClient, input: { page: number; limit: number; search?: string; lowStock?: boolean }) => {
    const where: Prisma.IngredientWhereInput = { deletedAt: null, ...(input.search ? { name: { contains: input.search } } : {}) };
    const [total, data] = await Promise.all([db.ingredient.count({ where }), db.ingredient.findMany({ where, select: ingredientListSelect, orderBy: { name: "asc" }, ...pageArgs(input.page, input.limit) })]);
    const filtered = input.lowStock ? data.filter((item) => item.stock && item.stock.quantityAvailable.lte(item.reorderLevel)) : data;
    return { total: input.lowStock ? filtered.length : total, data: filtered };
  },
  listDeletedIngredients: async (db: DbClient, input: { page: number; limit: number; search?: string }) => {
    const where: Prisma.IngredientWhereInput = {
      deletedAt: { not: null },
      ...(input.search ? { name: { contains: input.search } } : {}),
    };
    const [total, data] = await Promise.all([
      db.ingredient.count({ where }),
      db.ingredient.findMany({
        where,
        select: {
          id: true,
          name: true,
          deletedAt: true,
          unit: { select: { id: true, name: true, abbreviation: true } },
        },
        orderBy: { name: "asc" },
        ...pageArgs(input.page, input.limit),
      }),
    ]);
    return { total, data };
  },
  findIngredient: (db: DbClient, id: string) => db.ingredient.findUnique({ where: { id }, select: ingredientSelect }),
  findIngredientAny: (db: DbClient, id: string) => db.ingredient.findUnique({ where: { id } }),
  findIngredientByName: (db: DbClient, name: string) => db.ingredient.findUnique({ where: { name } }),
  createIngredient: (db: DbClient, data: Prisma.IngredientCreateInput) => db.ingredient.create({ data, select: ingredientSelect }),
  updateIngredient: (db: DbClient, id: string, data: Prisma.IngredientUpdateInput) => db.ingredient.update({ where: { id }, data, select: ingredientSelect }),

  listSuppliers: (db: DbClient, page: number, limit: number, search?: string) => Promise.all([db.supplier.count({ where: { deletedAt: null, ...(search ? { name: { contains: search } } : {}) } }), db.supplier.findMany({ where: { deletedAt: null, ...(search ? { name: { contains: search } } : {}) }, orderBy: { name: "asc" }, ...pageArgs(page, limit) })]),
  listDeletedSuppliers: async (db: DbClient, page: number, limit: number, search?: string) => {
    const where: Prisma.SupplierWhereInput = {
      deletedAt: { not: null },
      ...(search ? { name: { contains: search } } : {}),
    };
    const [total, data] = await Promise.all([
      db.supplier.count({ where }),
      db.supplier.findMany({
        where,
        select: { id: true, name: true, deletedAt: true },
        orderBy: { name: "asc" },
        ...pageArgs(page, limit),
      }),
    ]);
    return { total, data };
  },
  findSupplier: (db: DbClient, id: string) => db.supplier.findUnique({ where: { id } }),
  createSupplier: (db: DbClient, data: Prisma.SupplierCreateInput) => db.supplier.create({ data }),
  updateSupplier: (db: DbClient, id: string, data: Prisma.SupplierUpdateInput) => db.supplier.update({ where: { id }, data }),

  listRecipes: (db: DbClient, page: number, limit: number, search?: string) => Promise.all([db.recipe.count({ where: { deletedAt: null, ...(search ? { name: { contains: search } } : {}) } }), db.recipe.findMany({ where: { deletedAt: null, ...(search ? { name: { contains: search } } : {}) }, select: recipeSelect, orderBy: { name: "asc" }, ...pageArgs(page, limit) })]),
  listDeletedRecipes: (db: DbClient, page: number, limit: number, search?: string) => Promise.all([db.recipe.count({ where: { deletedAt: { not: null }, ...(search ? { name: { contains: search } } : {}) } }), db.recipe.findMany({ where: { deletedAt: { not: null }, ...(search ? { name: { contains: search } } : {}) }, select: recipeSelect, orderBy: { name: "asc" }, ...pageArgs(page, limit) })]),
  findRecipe: (db: DbClient, id: string) => db.recipe.findUnique({ where: { id }, select: recipeSelect }),
  findRecipeAny: (db: DbClient, id: string) => db.recipe.findUnique({ where: { id } }),
  findRecipeForRestore: (db: DbClient, id: string) => db.recipe.findUnique({ where: { id }, select: recipeSelect }),
  findRecipeByMenuItemId: (db: DbClient, menuItemId: string) => db.recipe.findUnique({ where: { menuItemId }, select: { id: true, deletedAt: true } }),
  findMenuItem: (db: DbClient, id: string) => db.menuItem.findUnique({ where: { id }, select: { id: true, deletedAt: true } }),
  createRecipe: (db: DbClient, data: Prisma.RecipeCreateInput) => db.recipe.create({ data, select: recipeSelect }),
  updateRecipe: (db: DbClient, id: string, data: Prisma.RecipeUpdateInput) => db.recipe.update({ where: { id }, data, select: recipeSelect }),
  deleteRecipe: (db: DbClient, id: string) => db.recipe.update({ where: { id }, data: { deletedAt: new Date() }, select: recipeSelect }),

  listStock: async (db: DbClient, input: { page: number; limit: number; ingredientId?: string; lowStock?: boolean }) => {
    const where: Prisma.StockWhereInput = { ...(input.ingredientId ? { ingredientId: input.ingredientId } : {}) };
    const [total, data] = await Promise.all([db.stock.count({ where }), db.stock.findMany({ where, select: stockSelect, orderBy: { ingredient: { name: "asc" } }, ...pageArgs(input.page, input.limit) })]);
    const filtered = input.lowStock ? data.filter((item) => item.quantityAvailable.lte(item.ingredient.reorderLevel)) : data;
    return { total: input.lowStock ? filtered.length : total, data: filtered };
  },
  findStockByIngredient: (db: DbClient, ingredientId: string) => db.stock.findUnique({ where: { ingredientId }, select: stockSelect }),
  findStock: (db: DbClient, id: string) => db.stock.findUnique({ where: { id } }),
  createStock: (db: DbClient, ingredientId: string) => db.stock.create({ data: { ingredient: { connect: { id: ingredientId } } }, select: stockSelect }),
  updateStock: (db: DbClient, id: string, quantityAvailable: Prisma.Decimal) => db.stock.update({ where: { id }, data: { quantityAvailable }, select: stockSelect }),
  updateStockIfSufficient: (db: DbClient, id: string, amount: Prisma.Decimal, quantity: Prisma.Decimal) => db.stock.updateMany({ where: { id, quantityAvailable: { gte: amount } }, data: { quantityAvailable: quantity } }),
  createTransaction: (db: DbClient, data: Prisma.StockTransactionUncheckedCreateInput) => db.stockTransaction.create({ data, select: transactionSelect }),
  listTransactions: (db: DbClient, input: { page: number; limit: number; ingredientId?: string; type?: StockTransactionType }) => Promise.all([db.stockTransaction.count({ where: { ...(input.type ? { type: input.type } : {}), ...(input.ingredientId ? { stock: { ingredientId: input.ingredientId } } : {}) } }), db.stockTransaction.findMany({ where: { ...(input.type ? { type: input.type } : {}), ...(input.ingredientId ? { stock: { ingredientId: input.ingredientId } } : {}) }, select: { ...transactionSelect, stock: { select: { ingredientId: true } } }, orderBy: { createdAt: "desc" }, ...pageArgs(input.page, input.limit) })]),

  listPurchaseOrders: (db: DbClient, input: { page: number; limit: number; status?: PurchaseOrderStatus; supplierId?: string }) => Promise.all([db.purchaseOrder.count({ where: { ...(input.status ? { status: input.status } : {}), ...(input.supplierId ? { supplierId: input.supplierId } : {}) } }), db.purchaseOrder.findMany({ where: { ...(input.status ? { status: input.status } : {}), ...(input.supplierId ? { supplierId: input.supplierId } : {}) }, select: purchaseSelect, orderBy: { orderDate: "desc" }, ...pageArgs(input.page, input.limit) })]),
  findPurchaseOrder: (db: DbClient, id: string) => db.purchaseOrder.findUnique({ where: { id }, select: purchaseSelect }),
  findPurchaseOrderAny: (db: DbClient, id: string) => db.purchaseOrder.findUnique({ where: { id } }),
  claimOrderedPurchaseOrder: (db: DbClient, id: string) => db.purchaseOrder.updateMany({ where: { id, status: "ORDERED" }, data: { status: "RECEIVED" } }),
  createPurchaseOrder: (db: DbClient, data: Prisma.PurchaseOrderCreateInput) => db.purchaseOrder.create({ data, select: purchaseSelect }),
  updatePurchaseOrder: (db: DbClient, id: string, data: Prisma.PurchaseOrderUpdateInput) => db.purchaseOrder.update({ where: { id }, data, select: purchaseSelect }),
  replacePurchaseItems: (db: DbClient, purchaseOrderId: string, items: Array<{ ingredientId: string; quantity: Prisma.Decimal; unitPrice: Prisma.Decimal }>) => db.purchaseOrderItem.createMany({ data: items.map((item) => ({ purchaseOrderId, ...item })) }),
  deletePurchaseItems: (db: DbClient, purchaseOrderId: string) => db.purchaseOrderItem.deleteMany({ where: { purchaseOrderId } }),
};

export { prisma };
