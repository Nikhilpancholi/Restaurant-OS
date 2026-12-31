import { Prisma } from "../../generated/prisma/client";
import type { PurchaseOrderStatus, StockReferenceType, StockTransactionType } from "../../generated/prisma/enums";
import { prisma } from "../../config/prisma";
import { AppError } from "../../shared/errors/AppError";
import { INVENTORY_ACCESS, PURCHASE_ORDER_TRANSITIONS } from "./inventory.constants";
import { inventoryRepository } from "./inventory.repository";
import type { CreateIngredientInput, CreatePurchaseOrderInput, CreateRecipeInput, CreateSupplierInput, CreateUnitInput, DbClient, InventoryActor, ListInput, RecipeItemInput, StockMutationInput, UpdateIngredientInput, UpdatePurchaseOrderInput, UpdateRecipeInput, UpdateSupplierInput, UpdateUnitInput } from "./inventory.types";

const decimal = (value: Prisma.Decimal | number | string) => value instanceof Prisma.Decimal ? value : new Prisma.Decimal(String(value));
const money = (value: Prisma.Decimal | number | string) => decimal(value);
const isAllowed = (actor: InventoryActor, roles: readonly string[]) => roles.includes(actor.role.name);
const ensureRead = (actor: InventoryActor) => { if (!isAllowed(actor, INVENTORY_ACCESS.READ)) throw new AppError("Forbidden", 403); };
const ensureWrite = (actor: InventoryActor) => { if (!isAllowed(actor, INVENTORY_ACCESS.WRITE)) throw new AppError("Forbidden", 403); };
const notFound = (name: string): never => { throw new AppError(`${name} not found`, 404); };
const activeIngredient = async (db: DbClient, id: string) => { const ingredient = await inventoryRepository.findIngredient(db, id); if (!ingredient || ingredient.deletedAt) notFound("Ingredient"); return ingredient; };
const page = (input: ListInput) => ({ page: input.page, limit: input.limit });
const paged = <T>(data: T[], total: number, input: ListInput) => ({ data, meta: { page: input.page, limit: input.limit, total, totalPages: Math.ceil(total / input.limit) } });
const handleConflict = (error: unknown): never => { if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw new AppError("A record with these unique values already exists", 409); throw error; };

const validateRecipeItems = async (db: DbClient, items: RecipeItemInput[]) => {
  for (const item of items) await activeIngredient(db, item.ingredientId);
};

const purchaseData = async (db: DbClient, input: CreatePurchaseOrderInput) => {
  const supplier = await inventoryRepository.findSupplier(db, input.supplierId);
  if (!supplier || supplier.deletedAt) notFound("Supplier");
  const seen = new Set<string>();
  let total = new Prisma.Decimal("0");
  for (const item of input.items) {
    if (seen.has(item.ingredientId)) throw new AppError("Purchase ingredients must be unique", 400);
    seen.add(item.ingredientId);
    await activeIngredient(db, item.ingredientId);
    total = total.add(money(item.unitPrice).mul(decimal(item.quantity)));
  }
  return { supplierId: input.supplierId, orderDate: input.orderDate ? new Date(input.orderDate) : undefined, totalAmount: total, items: input.items };
};

export const inventoryService = {
  async listUnits(actor: InventoryActor, input: ListInput) { ensureRead(actor); const [total, data] = await inventoryRepository.listUnits(prisma, input.page, input.limit, input.search); return paged(data, total, input); },
  async getUnit(actor: InventoryActor, id: string) { ensureRead(actor); return (await inventoryRepository.findUnit(prisma, id)) ?? notFound("Unit"); },
  async createUnit(actor: InventoryActor, input: CreateUnitInput) { ensureWrite(actor); try { return await inventoryRepository.createUnit(prisma, input); } catch (error) { return handleConflict(error); } },
  async updateUnit(actor: InventoryActor, id: string, input: UpdateUnitInput) { ensureWrite(actor); if (!(await inventoryRepository.findUnit(prisma, id))) notFound("Unit"); try { return await inventoryRepository.updateUnit(prisma, id, input); } catch (error) { return handleConflict(error); } },
  async deleteUnit(actor: InventoryActor, id: string) { ensureWrite(actor); if (!(await inventoryRepository.findUnit(prisma, id))) notFound("Unit"); if (await inventoryRepository.countUnitIngredients(prisma, id)) throw new AppError("Unit cannot be deleted while ingredients use it", 409); await inventoryRepository.deleteUnit(prisma, id); return { deleted: true }; },

  async listIngredients(actor: InventoryActor, input: ListInput) { ensureRead(actor); const result = await inventoryRepository.listIngredients(prisma, input); return paged(result.data, result.total, input); },
  async listDeletedIngredients(actor: InventoryActor, input: ListInput) {
    ensureWrite(actor);
    const result = await inventoryRepository.listDeletedIngredients(prisma, input);
    return paged(
      result.data.map(({ id, name, deletedAt, unit }) => ({
        id,
        name,
        deletedAt,
        unit: { id: unit.id, name: unit.name, abbreviation: unit.abbreviation },
      })),
      result.total,
      input
    );
  },
  async getIngredient(actor: InventoryActor, id: string) { ensureRead(actor); return (await inventoryRepository.findIngredient(prisma, id)) ?? notFound("Ingredient"); },
  async createIngredient(actor: InventoryActor, input: CreateIngredientInput) { ensureWrite(actor); if (!(await inventoryRepository.findUnit(prisma, input.unitId))) notFound("Unit"); try { return await inventoryRepository.createIngredient(prisma, { name: input.name, unit: { connect: { id: input.unitId } }, reorderLevel: decimal(input.reorderLevel ?? 0), costPerUnit: decimal(input.costPerUnit) }); } catch (error) { return handleConflict(error); } },
  async updateIngredient(actor: InventoryActor, id: string, input: UpdateIngredientInput) { ensureWrite(actor); const current = await inventoryRepository.findIngredientAny(prisma, id); if (!current || current.deletedAt) notFound("Ingredient"); if (input.unitId && !(await inventoryRepository.findUnit(prisma, input.unitId))) notFound("Unit"); try { return await inventoryRepository.updateIngredient(prisma, id, { ...(input.name !== undefined ? { name: input.name } : {}), ...(input.unitId !== undefined ? { unit: { connect: { id: input.unitId } } } : {}), ...(input.reorderLevel !== undefined ? { reorderLevel: decimal(input.reorderLevel) } : {}), ...(input.costPerUnit !== undefined ? { costPerUnit: decimal(input.costPerUnit) } : {}) }); } catch (error) { return handleConflict(error); } },
  async deleteIngredient(actor: InventoryActor, id: string) { ensureWrite(actor); const current = await inventoryRepository.findIngredientAny(prisma, id); if (!current || current.deletedAt) notFound("Ingredient"); await inventoryRepository.updateIngredient(prisma, id, { deletedAt: new Date() }); return { deleted: true }; },
  async restoreIngredient(actor: InventoryActor, id: string) { ensureWrite(actor); const current = await inventoryRepository.findIngredientAny(prisma, id); if (!current || !current.deletedAt) notFound("Deleted ingredient"); await inventoryRepository.updateIngredient(prisma, id, { deletedAt: null }); return inventoryRepository.findIngredient(prisma, id); },

  async listSuppliers(actor: InventoryActor, input: ListInput) { ensureRead(actor); const [total, data] = await inventoryRepository.listSuppliers(prisma, input.page, input.limit, input.search); return paged(data, total, input); },
  async listDeletedSuppliers(actor: InventoryActor, input: ListInput) {
    ensureWrite(actor);
    const result = await inventoryRepository.listDeletedSuppliers(
      prisma,
      input.page,
      input.limit,
      input.search
    );
    return paged(
      result.data.map(({ id, name, deletedAt }) => ({ id, name, deletedAt })),
      result.total,
      input
    );
  },
  async getSupplier(actor: InventoryActor, id: string) { ensureRead(actor); const value = await inventoryRepository.findSupplier(prisma, id); if (!value || value.deletedAt) notFound("Supplier"); return value; },
  async createSupplier(actor: InventoryActor, input: CreateSupplierInput) { ensureWrite(actor); return inventoryRepository.createSupplier(prisma, input); },
  async updateSupplier(actor: InventoryActor, id: string, input: UpdateSupplierInput) { ensureWrite(actor); const current = await inventoryRepository.findSupplier(prisma, id); if (!current || current.deletedAt) notFound("Supplier"); return inventoryRepository.updateSupplier(prisma, id, input); },
  async deleteSupplier(actor: InventoryActor, id: string) { ensureWrite(actor); const current = await inventoryRepository.findSupplier(prisma, id); if (!current || current.deletedAt) notFound("Supplier"); await inventoryRepository.updateSupplier(prisma, id, { deletedAt: new Date() }); return { deleted: true }; },
  async restoreSupplier(actor: InventoryActor, id: string) { ensureWrite(actor); const current = await inventoryRepository.findSupplier(prisma, id); if (!current || !current.deletedAt) notFound("Deleted supplier"); return inventoryRepository.updateSupplier(prisma, id, { deletedAt: null }); },

  async listRecipes(actor: InventoryActor, input: ListInput) { ensureRead(actor); const [total, data] = await inventoryRepository.listRecipes(prisma, input.page, input.limit, input.search); return paged(data, total, input); },
  async listDeletedRecipes(actor: InventoryActor, input: ListInput) {
    ensureRead(actor);
    const [total, data] = await inventoryRepository.listDeletedRecipes(
      prisma,
      input.page,
      input.limit,
      input.search
    );
    return paged(data, total, input);
  },
  async getRecipe(actor: InventoryActor, id: string) { ensureRead(actor); const value = await inventoryRepository.findRecipe(prisma, id); if (!value || value.deletedAt) notFound("Recipe"); return value; },
  async createRecipe(actor: InventoryActor, input: CreateRecipeInput) {
    ensureWrite(actor);
    return prisma.$transaction(async (tx) => {
      const menuItem = await inventoryRepository.findMenuItem(tx, input.menuItemId);
      if (!menuItem || menuItem.deletedAt) notFound("Menu item");

      const existing = await inventoryRepository.findRecipeByMenuItemId(
        tx,
        input.menuItemId
      );
      if (existing) {
        const message = existing.deletedAt
          ? "A soft-deleted recipe already exists for this menu item; restore it instead"
          : "A recipe already exists for this menu item";
        throw new AppError(message, 409);
      }

      await validateRecipeItems(tx, input.items);
      try {
        return await inventoryRepository.createRecipe(tx, {
          menuItem: { connect: { id: input.menuItemId } },
          name: input.name,
          yieldQuantity: decimal(input.yieldQuantity ?? 1),
          items: {
            create: input.items.map((item) => ({
              ingredient: { connect: { id: item.ingredientId } },
              quantityRequired: decimal(item.quantityRequired),
            })),
          },
        });
      } catch (error) {
        return handleConflict(error);
      }
    });
  },
  async updateRecipe(actor: InventoryActor, id: string, input: UpdateRecipeInput) { ensureWrite(actor); return prisma.$transaction(async (tx) => { const current = await inventoryRepository.findRecipeAny(tx, id); if (!current || current.deletedAt) notFound("Recipe"); if (input.menuItemId) { const menuItem = await inventoryRepository.findMenuItem(tx, input.menuItemId); if (!menuItem || menuItem.deletedAt) notFound("Menu item"); } if (input.items) { await validateRecipeItems(tx, input.items); await tx.recipeItem.deleteMany({ where: { recipeId: id } }); } return inventoryRepository.updateRecipe(tx, id, { ...(input.menuItemId ? { menuItem: { connect: { id: input.menuItemId } } } : {}), ...(input.name !== undefined ? { name: input.name } : {}), ...(input.yieldQuantity !== undefined ? { yieldQuantity: decimal(input.yieldQuantity) } : {}), ...(input.items ? { items: { create: input.items.map((item) => ({ ingredient: { connect: { id: item.ingredientId } }, quantityRequired: decimal(item.quantityRequired) })) } } : {}) }); }); },
  async deleteRecipe(actor: InventoryActor, id: string) { ensureWrite(actor); if (!(await inventoryRepository.findRecipe(prisma, id))) notFound("Recipe"); return inventoryRepository.deleteRecipe(prisma, id); },
  async restoreRecipe(actor: InventoryActor, id: string) {
    ensureWrite(actor);
    return prisma.$transaction(async (tx) => {
      const recipe = await inventoryRepository.findRecipeForRestore(tx, id);
      if (!recipe) throw new AppError("Recipe not found", 404);
      if (!recipe.deletedAt) throw new AppError("Recipe is already active", 409);

      const menuItem = await inventoryRepository.findMenuItem(tx, recipe.menuItemId);
      if (!menuItem || menuItem.deletedAt) {
        throw new AppError("Cannot restore recipe while its menu item is deleted", 409);
      }
      if (recipe.items.some((item) => item.ingredient.deletedAt !== null)) {
        throw new AppError("Cannot restore recipe while one or more ingredients are deleted", 409);
      }

      try {
        return await inventoryRepository.updateRecipe(tx, id, { deletedAt: null });
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
          throw new AppError("A recipe already exists for this menu item", 409);
        }
        throw error;
      }
    });
  },

  async listStock(actor: InventoryActor, input: ListInput) { ensureRead(actor); const result = await inventoryRepository.listStock(prisma, input); return paged(result.data, result.total, input); },
  async getStock(actor: InventoryActor, ingredientId: string) { ensureRead(actor); await activeIngredient(prisma, ingredientId); return (await inventoryRepository.findStockByIngredient(prisma, ingredientId)) ?? { ingredientId, quantityAvailable: new Prisma.Decimal("0"), transactions: [] }; },
  async listTransactions(actor: InventoryActor, input: ListInput) { ensureRead(actor); const [total, data] = await inventoryRepository.listTransactions(prisma, { page: input.page, limit: input.limit, ingredientId: input.ingredientId, type: input.type as StockTransactionType }); return paged(data, total, input); },
  async mutateStock(actor: InventoryActor, ingredientId: string, input: StockMutationInput, type: StockTransactionType, referenceType: StockReferenceType) { ensureWrite(actor); return prisma.$transaction(async (tx) => { await activeIngredient(tx, ingredientId); let stock = await inventoryRepository.findStockByIngredient(tx, ingredientId); if (!stock) stock = await inventoryRepository.createStock(tx, ingredientId); const amount = decimal(input.quantity); const decreases = type === "WASTAGE" || type === "USAGE" || amount.isNegative(); const movement = amount.abs(); const current = decimal(stock.quantityAvailable); const next = decreases ? current.sub(movement) : current.add(movement); if (next.isNegative()) throw new AppError("Insufficient stock", 400); if (decreases) { const updated = await inventoryRepository.updateStockIfSufficient(tx, stock.id, movement, next); if (updated.count !== 1) throw new AppError("Insufficient stock", 400); } else await inventoryRepository.updateStock(tx, stock.id, next); const transaction = await inventoryRepository.createTransaction(tx, { stockId: stock.id, type, quantity: decreases ? movement.negated() : movement, referenceType, referenceId: ingredientId, reason: input.reason ?? null, notes: input.notes ?? null }); return { stock: await inventoryRepository.findStockByIngredient(tx, ingredientId), transaction }; }); },

  async listPurchaseOrders(actor: InventoryActor, input: ListInput) { ensureRead(actor); const [total, data] = await inventoryRepository.listPurchaseOrders(prisma, { page: input.page, limit: input.limit, status: input.status as PurchaseOrderStatus, supplierId: input.supplierId }); return paged(data, total, input); },
  async getPurchaseOrder(actor: InventoryActor, id: string) { ensureRead(actor); return (await inventoryRepository.findPurchaseOrder(prisma, id)) ?? notFound("Purchase order"); },
  async createPurchaseOrder(actor: InventoryActor, input: CreatePurchaseOrderInput) { ensureWrite(actor); return prisma.$transaction(async (tx) => { const data = await purchaseData(tx, input); return inventoryRepository.createPurchaseOrder(tx, { supplier: { connect: { id: data.supplierId } }, orderDate: data.orderDate, status: "DRAFT", totalAmount: data.totalAmount, items: { create: data.items.map((item) => ({ ingredient: { connect: { id: item.ingredientId } }, quantity: decimal(item.quantity), unitPrice: money(item.unitPrice) })) } }); }); },
  async updatePurchaseOrder(actor: InventoryActor, id: string, input: UpdatePurchaseOrderInput) { ensureWrite(actor); return prisma.$transaction(async (tx) => { const current = await inventoryRepository.findPurchaseOrderAny(tx, id); if (!current) notFound("Purchase order"); if (current!.status !== "DRAFT") throw new AppError("Only draft purchase orders can be updated", 400); const merged: CreatePurchaseOrderInput = { supplierId: input.supplierId ?? current!.supplierId, orderDate: input.orderDate ?? current!.orderDate.toISOString(), items: input.items ?? (await tx.purchaseOrderItem.findMany({ where: { purchaseOrderId: id }, select: { ingredientId: true, quantity: true, unitPrice: true } })) }; const data = await purchaseData(tx, merged); await inventoryRepository.deletePurchaseItems(tx, id); await inventoryRepository.replacePurchaseItems(tx, id, data.items.map((item) => ({ ingredientId: item.ingredientId, quantity: decimal(item.quantity), unitPrice: money(item.unitPrice) }))); return inventoryRepository.updatePurchaseOrder(tx, id, { supplier: { connect: { id: data.supplierId } }, orderDate: data.orderDate, totalAmount: data.totalAmount }); }); },
  async changePurchaseStatus(actor: InventoryActor, id: string, status: PurchaseOrderStatus) { ensureWrite(actor); if (status === "RECEIVED") return this.receivePurchaseOrder(actor, id); return prisma.$transaction(async (tx) => { const current = await inventoryRepository.findPurchaseOrderAny(tx, id); if (!current) notFound("Purchase order"); if (!(PURCHASE_ORDER_TRANSITIONS[current!.status] as readonly string[]).includes(status)) throw new AppError(`Invalid purchase order transition from ${current!.status} to ${status}`, 400); return inventoryRepository.updatePurchaseOrder(tx, id, { status }); }); },
  async receivePurchaseOrder(actor: InventoryActor, id: string) { ensureWrite(actor); return prisma.$transaction(async (tx) => {
    const claimed = await inventoryRepository.claimOrderedPurchaseOrder(tx, id);
    if (claimed.count !== 1) {
      const existing = await inventoryRepository.findPurchaseOrderAny(tx, id);
      if (!existing) notFound("Purchase order");
      throw new AppError("Only ordered purchase orders can be received", 409);
    }

    const order = await inventoryRepository.findPurchaseOrder(tx, id);
    if (!order) throw new AppError("Purchase order not found", 404);

    for (const item of order.items) {
      let stock = await inventoryRepository.findStockByIngredient(tx, item.ingredientId);
      if (!stock) stock = await inventoryRepository.createStock(tx, item.ingredientId);
      const quantity = decimal(stock.quantityAvailable).add(decimal(item.quantity));
      await inventoryRepository.updateStock(tx, stock.id, quantity);
      await inventoryRepository.createTransaction(tx, { stockId: stock.id, type: "PURCHASE", quantity: decimal(item.quantity), referenceType: "PURCHASE", referenceId: order.id, reason: "Purchase order received", notes: null });
    }

    return order;
  }); },
};
