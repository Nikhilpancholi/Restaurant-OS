import type { Prisma } from "../../generated/prisma/client";
import type { RequestAuthenticatedEmployee } from "../auth/auth.types";

export type InventoryActor = RequestAuthenticatedEmployee;
export type DbClient = Prisma.TransactionClient | typeof import("../../config/prisma").prisma;

export type ListInput = { page: number; limit: number; search?: string; status?: string; ingredientId?: string; supplierId?: string; type?: string; lowStock?: boolean };
export type CreateUnitInput = { name: string; abbreviation: string };
export type UpdateUnitInput = Partial<CreateUnitInput>;
export type CreateIngredientInput = { name: string; unitId: string; reorderLevel?: number | string; costPerUnit: number | string };
export type UpdateIngredientInput = Partial<CreateIngredientInput>;
export type CreateSupplierInput = { name: string; contactPerson?: string | null; phone?: string | null; email?: string | null; address?: string | null };
export type UpdateSupplierInput = Partial<CreateSupplierInput>;
export type RecipeItemInput = { ingredientId: string; quantityRequired: number | string };
export type CreateRecipeInput = { menuItemId: string; name: string; yieldQuantity?: number | string; items: RecipeItemInput[] };
export type UpdateRecipeInput = Partial<Omit<CreateRecipeInput, "items">> & { items?: RecipeItemInput[] };
export type StockMutationInput = { quantity: number | string; reason?: string; notes?: string | null };
export type CreatePurchaseOrderInput = { supplierId: string; orderDate?: string; items: Array<{ ingredientId: string; quantity: number | string | Prisma.Decimal; unitPrice: number | string | Prisma.Decimal }> };
export type UpdatePurchaseOrderInput = Partial<CreatePurchaseOrderInput>;
