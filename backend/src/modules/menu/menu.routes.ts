import { Router } from "express";

import { requireAuth } from "../../middlewares/auth.middleware";
import { validate } from "../../middlewares/validate.middleware";

import {
  createMenuCategory,
  createMenuItem,
  createMenuVariant,
  deleteMenuCategory,
  deleteMenuItem,
  deleteMenuVariant,
  getMenuCategoryById,
  getMenuItemById,
  getMenuVariantById,
  listMenuCategories,
  listMenuItems,
  listMenuVariants,
  restoreMenuCategory,
  restoreMenuItem,
  restoreMenuVariant,
  updateMenuCategory,
  updateMenuItem,
  updateMenuItemAvailability,
  updateMenuVariant,
} from "./menu.controller";
import {
  createMenuCategorySchema,
  createMenuItemSchema,
  createMenuVariantSchema,
  listMenuCategoriesSchema,
  listMenuItemsSchema,
  listMenuVariantsSchema,
  menuCategoryIdParamSchema,
  menuItemIdParamSchema,
  menuVariantIdParamSchema,
  restoreMenuCategorySchema,
  restoreMenuItemSchema,
  restoreMenuVariantSchema,
  updateMenuCategorySchema,
  updateMenuItemAvailabilitySchema,
  updateMenuItemSchema,
  updateMenuVariantSchema,
} from "./menu.validation";

const router = Router();

router.use(requireAuth);

router.get("/categories", validate(listMenuCategoriesSchema), listMenuCategories);
router.get("/categories/:id", validate(menuCategoryIdParamSchema), getMenuCategoryById);
router.post("/categories", validate(createMenuCategorySchema), createMenuCategory);
router.patch("/categories/:id", validate(updateMenuCategorySchema), updateMenuCategory);
router.delete("/categories/:id", validate(menuCategoryIdParamSchema), deleteMenuCategory);
router.patch(
  "/categories/:id/restore",
  validate(restoreMenuCategorySchema),
  restoreMenuCategory
);

router.get("/items", validate(listMenuItemsSchema), listMenuItems);
router.get("/items/:id", validate(menuItemIdParamSchema), getMenuItemById);
router.post("/items", validate(createMenuItemSchema), createMenuItem);
router.patch("/items/:id", validate(updateMenuItemSchema), updateMenuItem);
router.patch(
  "/items/:id/availability",
  validate(updateMenuItemAvailabilitySchema),
  updateMenuItemAvailability
);
router.delete("/items/:id", validate(menuItemIdParamSchema), deleteMenuItem);
router.patch("/items/:id/restore", validate(restoreMenuItemSchema), restoreMenuItem);

router.get(
  "/items/:menuItemId/variants",
  validate(listMenuVariantsSchema),
  listMenuVariants
);
router.post(
  "/items/:menuItemId/variants",
  validate(createMenuVariantSchema),
  createMenuVariant
);
router.get("/variants/:id", validate(menuVariantIdParamSchema), getMenuVariantById);
router.patch("/variants/:id", validate(updateMenuVariantSchema), updateMenuVariant);
router.delete("/variants/:id", validate(menuVariantIdParamSchema), deleteMenuVariant);
router.patch("/variants/:id/restore", validate(restoreMenuVariantSchema), restoreMenuVariant);

export default router;
