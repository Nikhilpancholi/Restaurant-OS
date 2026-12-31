import { Router } from "express";
import { requireAuth } from "../../middlewares/auth.middleware";
import { validate } from "../../middlewares/validate.middleware";
import * as c from "./inventory.controller";
import * as v from "./inventory.validation";

const router = Router();
router.use(requireAuth);

router.get("/units", validate(v.unitListSchema), c.listUnits);
router.get("/units/:id", validate(v.unitIdSchema), c.getUnit);
router.post("/units", validate(v.createUnitSchema), c.createUnit);
router.patch("/units/:id", validate(v.updateUnitSchema), c.updateUnit);
router.delete("/units/:id", validate(v.unitIdSchema), c.deleteUnit);

router.get("/ingredients", validate(v.ingredientListSchema), c.listIngredients);
router.get("/ingredients/deleted", validate(v.deletedIngredientListSchema), c.listDeletedIngredients);
router.get("/ingredients/:id", validate(v.ingredientIdSchema), c.getIngredient);
router.post("/ingredients", validate(v.createIngredientSchema), c.createIngredient);
router.patch("/ingredients/:id", validate(v.updateIngredientSchema), c.updateIngredient);
router.delete("/ingredients/:id", validate(v.ingredientIdSchema), c.deleteIngredient);
router.patch("/ingredients/:id/restore", validate(v.ingredientIdSchema), c.restoreIngredient);

router.get("/suppliers", validate(v.supplierListSchema), c.listSuppliers);
router.get("/suppliers/deleted", validate(v.deletedSupplierListSchema), c.listDeletedSuppliers);
router.get("/suppliers/:id", validate(v.supplierIdSchema), c.getSupplier);
router.post("/suppliers", validate(v.createSupplierSchema), c.createSupplier);
router.patch("/suppliers/:id", validate(v.updateSupplierSchema), c.updateSupplier);
router.delete("/suppliers/:id", validate(v.supplierIdSchema), c.deleteSupplier);
router.patch("/suppliers/:id/restore", validate(v.supplierIdSchema), c.restoreSupplier);

router.get("/recipes", validate(v.recipeListSchema), c.listRecipes);
router.get("/recipes/deleted", validate(v.deletedRecipeListSchema), c.listDeletedRecipes);
router.get("/recipes/:id", validate(v.recipeIdSchema), c.getRecipe);
router.post("/recipes", validate(v.createRecipeSchema), c.createRecipe);
router.patch("/recipes/:id", validate(v.updateRecipeSchema), c.updateRecipe);
router.delete("/recipes/:id", validate(v.recipeIdSchema), c.deleteRecipe);
router.patch("/recipes/:id/restore", validate(v.recipeIdSchema), c.restoreRecipe);

router.get("/stock", validate(v.stockListSchema), c.listStock);
router.get("/stock/:id", validate(v.ingredientIdSchema), c.getStock);
router.post("/stock/:id/adjustments", validate(v.stockMutationSchema), c.adjustStock);
router.post("/stock/:id/wastage", validate(v.wastageSchema), c.recordWastage);
router.post("/stock/:id/usage", validate(v.usageSchema), c.recordUsage);
router.get("/transactions", validate(v.transactionListSchema), c.listTransactions);

router.get("/purchase-orders", validate(v.purchaseListSchema), c.listPurchaseOrders);
router.get("/purchase-orders/:id", validate(v.purchaseIdSchema), c.getPurchaseOrder);
router.post("/purchase-orders", validate(v.createPurchaseSchema), c.createPurchaseOrder);
router.patch("/purchase-orders/:id", validate(v.updatePurchaseSchema), c.updatePurchaseOrder);
router.patch("/purchase-orders/:id/status", validate(v.purchaseStatusSchema), c.changePurchaseStatus);
router.post("/purchase-orders/:id/receive", validate(v.receivePurchaseSchema), c.receivePurchaseOrder);

export default router;
