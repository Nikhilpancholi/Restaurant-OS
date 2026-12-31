import { z } from "zod";

const text = (name: string) => z.string().trim().min(1, `${name} is required`);
const id = (name: string) => text(name);
const decimal = (name: string, minimum = 0) => z.union([z.number(), z.string().trim().min(1)]).refine((value) => Number.isFinite(Number(value)) && Number(value) >= minimum, `${name} must be at least ${minimum}`);
const signedDecimal = (name: string) => z.union([z.number(), z.string().trim().min(1)]).refine((value) => Number.isFinite(Number(value)) && Number(value) !== 0, `${name} must be a non-zero number`);
const optionalObject = z.object({}).strict().optional();
const pagination = z.object({ page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(100).default(20) }).strict();
const params = (name: string) => z.object({ id: id(name) }).strict();
const list = (extra: Record<string, z.ZodTypeAny> = {}) => z.object({ query: pagination.extend(extra), params: optionalObject, body: optionalObject }).strict();

export const unitListSchema = list({ search: z.string().trim().optional() });
export const unitIdSchema = z.object({ params: params("Unit ID"), query: optionalObject, body: optionalObject }).strict();
export const createUnitSchema = z.object({ body: z.object({ name: text("Name"), abbreviation: text("Abbreviation") }).strict(), params: optionalObject, query: optionalObject }).strict();
export const updateUnitSchema = z.object({ params: params("Unit ID"), body: z.object({ name: text("Name").optional(), abbreviation: text("Abbreviation").optional() }).strict().refine((v) => Object.keys(v).length > 0, "At least one field is required"), query: optionalObject }).strict();

const ingredientBody = z.object({ name: text("Name"), unitId: id("Unit ID"), reorderLevel: decimal("Reorder level").default(0), costPerUnit: decimal("Cost per unit") }).strict();
export const lowStockSchema = z.preprocess(
  (value) => {
    if (typeof value === "string") {
      const normalized = value.trim().toLowerCase();
      if (normalized === "true" || normalized === "1") return true;
      if (normalized === "false" || normalized === "0") return false;
    }
    return value;
  },
  z.boolean().optional(),
);
export const ingredientListSchema = list({ search: z.string().trim().optional(), lowStock: lowStockSchema });
export const deletedIngredientListSchema = list({ search: z.string().trim().optional() });
export const ingredientIdSchema = z.object({ params: params("Ingredient ID"), query: optionalObject, body: optionalObject }).strict();
export const createIngredientSchema = z.object({ body: ingredientBody, params: optionalObject, query: optionalObject }).strict();
export const updateIngredientSchema = z.object({ params: params("Ingredient ID"), body: ingredientBody.partial().refine((v) => Object.keys(v).length > 0, "At least one field is required"), query: optionalObject }).strict();

const supplierBody = z.object({ name: text("Name"), contactPerson: z.string().trim().nullish(), phone: z.string().trim().nullish(), email: z.string().email().nullish(), address: z.string().trim().nullish() }).strict();
export const supplierListSchema = list({ search: z.string().trim().optional() });
export const deletedSupplierListSchema = list({ search: z.string().trim().optional() });
export const supplierIdSchema = ingredientIdSchema;
export const createSupplierSchema = z.object({ body: supplierBody, params: optionalObject, query: optionalObject }).strict();
export const updateSupplierSchema = z.object({ params: params("Supplier ID"), body: supplierBody.partial().refine((v) => Object.keys(v).length > 0, "At least one field is required"), query: optionalObject }).strict();

const recipeItem = z.object({ ingredientId: id("Ingredient ID"), quantityRequired: decimal("Quantity", 0.0001) }).strict();
const recipeBody = z.object({ menuItemId: id("Menu item ID"), name: text("Name"), yieldQuantity: decimal("Yield quantity", 0.0001).default(1), items: z.array(recipeItem).min(1).refine((items) => new Set(items.map((item) => item.ingredientId)).size === items.length, "Recipe ingredients must be unique") }).strict();
export const recipeListSchema = list({ search: z.string().trim().optional() });
export const deletedRecipeListSchema = recipeListSchema;
export const recipeIdSchema = ingredientIdSchema;
export const createRecipeSchema = z.object({ body: recipeBody, params: optionalObject, query: optionalObject }).strict();
export const updateRecipeSchema = z.object({ params: params("Recipe ID"), body: recipeBody.partial().extend({ items: z.array(recipeItem).min(1).optional() }).strict().refine((v) => Object.keys(v).length > 0, "At least one field is required").refine((v) => !v.items || new Set(v.items.map((item) => item.ingredientId)).size === v.items.length, "Recipe ingredients must be unique"), query: optionalObject }).strict();

export const stockListSchema = list({ ingredientId: z.string().trim().optional(), lowStock: lowStockSchema });
export const transactionListSchema = list({ ingredientId: z.string().trim().optional(), type: z.enum(["PURCHASE", "USAGE", "WASTAGE", "ADJUSTMENT"]).optional() });
export const stockMutationSchema = z.object({ params: params("Ingredient ID"), body: z.object({ quantity: signedDecimal("Quantity"), reason: text("Reason"), notes: z.string().trim().nullish() }).strict(), query: optionalObject }).strict();
export const wastageSchema = z.object({ params: params("Ingredient ID"), body: z.object({ quantity: decimal("Quantity", 0.0001), reason: text("Reason"), notes: z.string().trim().nullish() }).strict(), query: optionalObject }).strict();
export const usageSchema = z.object({ params: params("Ingredient ID"), body: z.object({ quantity: decimal("Quantity", 0.0001), notes: z.string().trim().nullish() }).strict(), query: optionalObject }).strict();

const purchaseItem = z.object({ ingredientId: id("Ingredient ID"), quantity: decimal("Quantity", 0.0001), unitPrice: decimal("Unit price", 0) }).strict();
const purchaseBody = z.object({ supplierId: id("Supplier ID"), orderDate: z.string().datetime().optional(), items: z.array(purchaseItem).min(1).refine((items) => new Set(items.map((item) => item.ingredientId)).size === items.length, "Purchase ingredients must be unique") }).strict();
export const purchaseListSchema = list({ status: z.enum(["DRAFT", "ORDERED", "RECEIVED", "CANCELLED"]).optional(), supplierId: z.string().trim().optional() });
export const purchaseIdSchema = ingredientIdSchema;
export const createPurchaseSchema = z.object({ body: purchaseBody, params: optionalObject, query: optionalObject }).strict();
export const updatePurchaseSchema = z.object({ params: params("Purchase order ID"), body: purchaseBody.partial().refine((v) => Object.keys(v).length > 0, "At least one field is required"), query: optionalObject }).strict();
export const purchaseStatusSchema = z.object({ params: params("Purchase order ID"), body: z.object({ status: z.enum(["DRAFT", "ORDERED", "RECEIVED", "CANCELLED"]) }).strict(), query: optionalObject }).strict();
export const receivePurchaseSchema = z.object({ params: params("Purchase order ID"), body: optionalObject, query: optionalObject }).strict();
