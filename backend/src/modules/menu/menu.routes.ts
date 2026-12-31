import { Router } from "express";

import { requireAuth } from "../../middlewares/auth.middleware";
import { validate } from "../../middlewares/validate.middleware";

import {
  createMenuCategory,
  createMenuItem,
  createMenuModifier,
  createMenuModifierGroup,
  createMenuVariant,
  deleteMenuCategory,
  deleteMenuItem,
  deleteMenuModifier,
  deleteMenuModifierGroup,
  deleteMenuVariant,
  getMenuCategoryById,
  getMenuItemById,
  getMenuModifierById,
  getMenuModifierGroupById,
  getMenuVariantById,
  listMenuCategories,
  listDeletedMenuCategories,
  listDeletedMenuItems,
  listDeletedMenuModifierGroups,
  listDeletedMenuModifiers,
  listDeletedMenuVariants,
  listMenuItems,
  listMenuModifierGroups,
  listMenuModifiers,
  listMenuVariants,
  restoreMenuCategory,
  restoreMenuItem,
  restoreMenuModifier,
  restoreMenuModifierGroup,
  restoreMenuVariant,
  updateMenuCategory,
  updateMenuItem,
  updateMenuItemAvailability,
  updateMenuModifier,
  updateMenuModifierAvailability,
  updateMenuModifierGroup,
  updateMenuVariant,
} from "./menu.controller";
import {
  createMenuCategorySchema,
  createMenuItemSchema,
  createMenuModifierGroupSchema,
  createMenuModifierSchema,
  createMenuVariantSchema,
  deletedMenuCategoriesSchema,
  deletedMenuItemsSchema,
  listDeletedMenuModifierGroupsSchema,
  listDeletedMenuModifiersSchema,
  listDeletedMenuVariantsSchema,
  listMenuCategoriesSchema,
  listMenuItemsSchema,
  listMenuModifierGroupsSchema,
  listMenuModifiersSchema,
  listMenuVariantsSchema,
  menuCategoryIdParamSchema,
  menuItemIdParamSchema,
  menuItemModifierGroupsParamSchema,
  menuModifierIdParamSchema,
  menuVariantIdParamSchema,
  menuModifierGroupIdParamSchema,
  restoreMenuCategorySchema,
  restoreMenuItemSchema,
  restoreMenuModifierGroupSchema,
  restoreMenuModifierSchema,
  restoreMenuVariantSchema,
  updateMenuCategorySchema,
  updateMenuItemAvailabilitySchema,
  updateMenuItemSchema,
  updateMenuModifierAvailabilitySchema,
  updateMenuModifierGroupSchema,
  updateMenuModifierSchema,
  updateMenuVariantSchema,
} from "./menu.validation";

const router = Router();

router.use(requireAuth);

router.get("/categories", validate(listMenuCategoriesSchema), listMenuCategories);
router.get("/categories/deleted", validate(deletedMenuCategoriesSchema), listDeletedMenuCategories);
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
router.get("/items/deleted", validate(deletedMenuItemsSchema), listDeletedMenuItems);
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
  "/items/:menuItemId/variants/deleted",
  validate(listDeletedMenuVariantsSchema),
  listDeletedMenuVariants
);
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

router.get(
  "/items/:menuItemId/modifier-groups/deleted",
  validate(listDeletedMenuModifierGroupsSchema),
  listDeletedMenuModifierGroups
);
router.get(
  "/items/:menuItemId/modifier-groups",
  validate(listMenuModifierGroupsSchema),
  listMenuModifierGroups
);
router.post(
  "/items/:menuItemId/modifier-groups",
  validate(createMenuModifierGroupSchema),
  createMenuModifierGroup
);
router.get(
  "/modifier-groups/:id",
  validate(menuModifierGroupIdParamSchema),
  getMenuModifierGroupById
);
router.patch(
  "/modifier-groups/:id",
  validate(updateMenuModifierGroupSchema),
  updateMenuModifierGroup
);
router.delete(
  "/modifier-groups/:id",
  validate(menuModifierGroupIdParamSchema),
  deleteMenuModifierGroup
);
router.patch(
  "/modifier-groups/:id/restore",
  validate(restoreMenuModifierGroupSchema),
  restoreMenuModifierGroup
);

router.get(
  "/modifier-groups/:modifierGroupId/modifiers/deleted",
  validate(listDeletedMenuModifiersSchema),
  listDeletedMenuModifiers
);
router.get(
  "/modifier-groups/:modifierGroupId/modifiers",
  validate(listMenuModifiersSchema),
  listMenuModifiers
);
router.post(
  "/modifier-groups/:modifierGroupId/modifiers",
  validate(createMenuModifierSchema),
  createMenuModifier
);
router.get("/modifiers/:id", validate(menuModifierIdParamSchema), getMenuModifierById);
router.patch("/modifiers/:id", validate(updateMenuModifierSchema), updateMenuModifier);
router.patch(
  "/modifiers/:id/availability",
  validate(updateMenuModifierAvailabilitySchema),
  updateMenuModifierAvailability
);
router.delete("/modifiers/:id", validate(menuModifierIdParamSchema), deleteMenuModifier);
router.patch("/modifiers/:id/restore", validate(restoreMenuModifierSchema), restoreMenuModifier);

export default router;
