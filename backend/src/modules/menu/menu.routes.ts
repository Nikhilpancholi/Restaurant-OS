import { Router } from "express";

import { requireAuth } from "../../middlewares/auth.middleware";
import { validate } from "../../middlewares/validate.middleware";

import {
  createMenuCategory,
  createMenuItem,
  deleteMenuCategory,
  deleteMenuItem,
  getMenuCategoryById,
  getMenuItemById,
  listMenuCategories,
  listMenuItems,
  restoreMenuCategory,
  restoreMenuItem,
  updateMenuCategory,
  updateMenuItem,
  updateMenuItemAvailability,
} from "./menu.controller";
import {
  createMenuCategorySchema,
  createMenuItemSchema,
  listMenuCategoriesSchema,
  listMenuItemsSchema,
  menuCategoryIdParamSchema,
  menuItemIdParamSchema,
  restoreMenuCategorySchema,
  restoreMenuItemSchema,
  updateMenuCategorySchema,
  updateMenuItemAvailabilitySchema,
  updateMenuItemSchema,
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

export default router;
