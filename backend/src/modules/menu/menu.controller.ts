import type { Request, Response } from "express";
import type { z } from "zod";

import { AppError } from "../../shared/errors/AppError";
import { asyncHandler } from "../../shared/utils/asyncHandler";
import { ApiResponse } from "../../shared/utils/ApiResponse";
import { getValidatedData } from "../../middlewares/validate.middleware";
import { MENU_MESSAGES } from "./menu.constants";
import { menuService } from "./menu.service";
import * as v from "./menu.validation";

const getAuthenticatedEmployee = (req: Request) => {
  if (!req.authenticatedEmployee) throw new AppError("Unauthorized", 401);
  return req.authenticatedEmployee;
};

export const listMenuCategories = asyncHandler(async (req: Request, res: Response) => {
  const { query } = getValidatedData<z.output<typeof v.listMenuCategoriesSchema>>(res, ["query"]);
  const result = await menuService.listMenuCategories(getAuthenticatedEmployee(req), query);
  res.status(200).json(new ApiResponse(MENU_MESSAGES.categoriesListSuccess, result));
});
export const listDeletedMenuCategories = asyncHandler(async (req: Request, res: Response) => {
  const { query } = getValidatedData<z.output<typeof v.deletedMenuCategoriesSchema>>(res, ["query"]);
  const result = await menuService.listDeletedMenuCategories(getAuthenticatedEmployee(req), query);
  res.status(200).json(new ApiResponse(MENU_MESSAGES.categoriesListSuccess, result));
});
export const getMenuCategoryById = asyncHandler(async (req: Request, res: Response) => {
  const { params } = getValidatedData<z.output<typeof v.menuCategoryIdParamSchema>>(res, ["params"]);
  const category = await menuService.getMenuCategoryById(getAuthenticatedEmployee(req), params.id);
  res.status(200).json(new ApiResponse(MENU_MESSAGES.categoryGetSuccess, { category }));
});
export const createMenuCategory = asyncHandler(async (req: Request, res: Response) => {
  const { body } = getValidatedData<z.output<typeof v.createMenuCategorySchema>>(res, ["body"]);
  const category = await menuService.createMenuCategory(getAuthenticatedEmployee(req), body);
  res.status(201).json(new ApiResponse(MENU_MESSAGES.categoryCreateSuccess, { category }));
});
export const updateMenuCategory = asyncHandler(async (req: Request, res: Response) => {
  const { params, body } = getValidatedData<z.output<typeof v.updateMenuCategorySchema>>(res, ["params", "body"]);
  const category = await menuService.updateMenuCategory(getAuthenticatedEmployee(req), params.id, body);
  res.status(200).json(new ApiResponse(MENU_MESSAGES.categoryUpdateSuccess, { category }));
});
export const deleteMenuCategory = asyncHandler(async (req: Request, res: Response) => {
  const { params } = getValidatedData<z.output<typeof v.menuCategoryIdParamSchema>>(res, ["params"]);
  await menuService.deleteMenuCategory(getAuthenticatedEmployee(req), params.id);
  res.status(200).json(new ApiResponse(MENU_MESSAGES.categoryDeleteSuccess, { deleted: true }));
});
export const restoreMenuCategory = asyncHandler(async (req: Request, res: Response) => {
  const { params } = getValidatedData<z.output<typeof v.restoreMenuCategorySchema>>(res, ["params"]);
  const category = await menuService.restoreMenuCategory(getAuthenticatedEmployee(req), params.id);
  res.status(200).json(new ApiResponse(MENU_MESSAGES.categoryRestoreSuccess, { category }));
});

export const listMenuItems = asyncHandler(async (req: Request, res: Response) => {
  const { query } = getValidatedData<z.output<typeof v.listMenuItemsSchema>>(res, ["query"]);
  const result = await menuService.listMenuItems(getAuthenticatedEmployee(req), query);
  res.status(200).json(new ApiResponse(MENU_MESSAGES.itemsListSuccess, result));
});
export const listDeletedMenuItems = asyncHandler(async (req: Request, res: Response) => {
  const { query } = getValidatedData<z.output<typeof v.deletedMenuItemsSchema>>(res, ["query"]);
  const result = await menuService.listDeletedMenuItems(getAuthenticatedEmployee(req), query);
  res.status(200).json(new ApiResponse(MENU_MESSAGES.itemsListSuccess, result));
});
export const getMenuItemById = asyncHandler(async (req: Request, res: Response) => {
  const { params } = getValidatedData<z.output<typeof v.menuItemIdParamSchema>>(res, ["params"]);
  const item = await menuService.getMenuItemById(getAuthenticatedEmployee(req), params.id);
  res.status(200).json(new ApiResponse(MENU_MESSAGES.itemGetSuccess, { item }));
});
export const createMenuItem = asyncHandler(async (req: Request, res: Response) => {
  const { body } = getValidatedData<z.output<typeof v.createMenuItemSchema>>(res, ["body"]);
  const item = await menuService.createMenuItem(getAuthenticatedEmployee(req), body);
  res.status(201).json(new ApiResponse(MENU_MESSAGES.itemCreateSuccess, { item }));
});
export const updateMenuItem = asyncHandler(async (req: Request, res: Response) => {
  const { params, body } = getValidatedData<z.output<typeof v.updateMenuItemSchema>>(res, ["params", "body"]);
  const item = await menuService.updateMenuItem(getAuthenticatedEmployee(req), params.id, body);
  res.status(200).json(new ApiResponse(MENU_MESSAGES.itemUpdateSuccess, { item }));
});
export const updateMenuItemAvailability = asyncHandler(async (req: Request, res: Response) => {
  const { params, body } = getValidatedData<z.output<typeof v.updateMenuItemAvailabilitySchema>>(res, ["params", "body"]);
  const item = await menuService.updateMenuItemAvailability(getAuthenticatedEmployee(req), params.id, body);
  res.status(200).json(new ApiResponse(MENU_MESSAGES.itemAvailabilitySuccess, { item }));
});
export const deleteMenuItem = asyncHandler(async (req: Request, res: Response) => {
  const { params } = getValidatedData<z.output<typeof v.menuItemIdParamSchema>>(res, ["params"]);
  await menuService.deleteMenuItem(getAuthenticatedEmployee(req), params.id);
  res.status(200).json(new ApiResponse(MENU_MESSAGES.itemDeleteSuccess, { deleted: true }));
});
export const restoreMenuItem = asyncHandler(async (req: Request, res: Response) => {
  const { params } = getValidatedData<z.output<typeof v.restoreMenuItemSchema>>(res, ["params"]);
  const item = await menuService.restoreMenuItem(getAuthenticatedEmployee(req), params.id);
  res.status(200).json(new ApiResponse(MENU_MESSAGES.itemRestoreSuccess, { item }));
});

export const listMenuVariants = asyncHandler(async (req: Request, res: Response) => {
  const { params, query } = getValidatedData<z.output<typeof v.listMenuVariantsSchema>>(res, ["params", "query"]);
  const result = await menuService.listMenuVariants(getAuthenticatedEmployee(req), params.menuItemId, query);
  res.status(200).json(new ApiResponse(MENU_MESSAGES.variantsListSuccess, result));
});
export const listDeletedMenuVariants = asyncHandler(async (req: Request, res: Response) => {
  const { params, query } = getValidatedData<z.output<typeof v.listDeletedMenuVariantsSchema>>(res, ["params", "query"]);
  const result = await menuService.listDeletedMenuVariants(getAuthenticatedEmployee(req), params.menuItemId, query);
  res.status(200).json(new ApiResponse(MENU_MESSAGES.variantsListSuccess, result));
});
export const getMenuVariantById = asyncHandler(async (req: Request, res: Response) => {
  const { params } = getValidatedData<z.output<typeof v.menuVariantIdParamSchema>>(res, ["params"]);
  const variant = await menuService.getMenuVariantById(getAuthenticatedEmployee(req), params.id);
  res.status(200).json(new ApiResponse(MENU_MESSAGES.variantGetSuccess, { variant }));
});
export const createMenuVariant = asyncHandler(async (req: Request, res: Response) => {
  const { params, body } = getValidatedData<z.output<typeof v.createMenuVariantSchema>>(res, ["params", "body"]);
  const variant = await menuService.createMenuVariant(getAuthenticatedEmployee(req), params.menuItemId, body);
  res.status(201).json(new ApiResponse(MENU_MESSAGES.variantCreateSuccess, { variant }));
});
export const updateMenuVariant = asyncHandler(async (req: Request, res: Response) => {
  const { params, body } = getValidatedData<z.output<typeof v.updateMenuVariantSchema>>(res, ["params", "body"]);
  const variant = await menuService.updateMenuVariant(getAuthenticatedEmployee(req), params.id, body);
  res.status(200).json(new ApiResponse(MENU_MESSAGES.variantUpdateSuccess, { variant }));
});
export const deleteMenuVariant = asyncHandler(async (req: Request, res: Response) => {
  const { params } = getValidatedData<z.output<typeof v.menuVariantIdParamSchema>>(res, ["params"]);
  await menuService.deleteMenuVariant(getAuthenticatedEmployee(req), params.id);
  res.status(200).json(new ApiResponse(MENU_MESSAGES.variantDeleteSuccess, { deleted: true }));
});
export const restoreMenuVariant = asyncHandler(async (req: Request, res: Response) => {
  const { params } = getValidatedData<z.output<typeof v.restoreMenuVariantSchema>>(res, ["params"]);
  const variant = await menuService.restoreMenuVariant(getAuthenticatedEmployee(req), params.id);
  res.status(200).json(new ApiResponse(MENU_MESSAGES.variantRestoreSuccess, { variant }));
});

export const listMenuModifierGroups = asyncHandler(async (req: Request, res: Response) => {
  const { params, query } = getValidatedData<z.output<typeof v.listMenuModifierGroupsSchema>>(res, ["params", "query"]);
  const result = await menuService.listMenuModifierGroups(getAuthenticatedEmployee(req), params.menuItemId, query);
  res.status(200).json(new ApiResponse(MENU_MESSAGES.modifierGroupsListSuccess, result));
});
export const listDeletedMenuModifierGroups = asyncHandler(async (req: Request, res: Response) => {
  const { params, query } = getValidatedData<z.output<typeof v.listDeletedMenuModifierGroupsSchema>>(res, ["params", "query"]);
  const result = await menuService.listDeletedMenuModifierGroups(getAuthenticatedEmployee(req), params.menuItemId, query);
  res.status(200).json(new ApiResponse(MENU_MESSAGES.modifierGroupsListSuccess, result));
});
export const getMenuModifierGroupById = asyncHandler(async (req: Request, res: Response) => {
  const { params } = getValidatedData<z.output<typeof v.menuModifierGroupIdParamSchema>>(res, ["params"]);
  const modifierGroup = await menuService.getMenuModifierGroupById(getAuthenticatedEmployee(req), params.id);
  res.status(200).json(new ApiResponse(MENU_MESSAGES.modifierGroupGetSuccess, { modifierGroup }));
});
export const createMenuModifierGroup = asyncHandler(async (req: Request, res: Response) => {
  const { params, body } = getValidatedData<z.output<typeof v.createMenuModifierGroupSchema>>(res, ["params", "body"]);
  const modifierGroup = await menuService.createMenuModifierGroup(getAuthenticatedEmployee(req), params.menuItemId, body);
  res.status(201).json(new ApiResponse(MENU_MESSAGES.modifierGroupCreateSuccess, { modifierGroup }));
});
export const updateMenuModifierGroup = asyncHandler(async (req: Request, res: Response) => {
  const { params, body } = getValidatedData<z.output<typeof v.updateMenuModifierGroupSchema>>(res, ["params", "body"]);
  const modifierGroup = await menuService.updateMenuModifierGroup(getAuthenticatedEmployee(req), params.id, body);
  res.status(200).json(new ApiResponse(MENU_MESSAGES.modifierGroupUpdateSuccess, { modifierGroup }));
});
export const deleteMenuModifierGroup = asyncHandler(async (req: Request, res: Response) => {
  const { params } = getValidatedData<z.output<typeof v.menuModifierGroupIdParamSchema>>(res, ["params"]);
  await menuService.deleteMenuModifierGroup(getAuthenticatedEmployee(req), params.id);
  res.status(200).json(new ApiResponse(MENU_MESSAGES.modifierGroupDeleteSuccess, { deleted: true }));
});
export const restoreMenuModifierGroup = asyncHandler(async (req: Request, res: Response) => {
  const { params } = getValidatedData<z.output<typeof v.restoreMenuModifierGroupSchema>>(res, ["params"]);
  const modifierGroup = await menuService.restoreMenuModifierGroup(getAuthenticatedEmployee(req), params.id);
  res.status(200).json(new ApiResponse(MENU_MESSAGES.modifierGroupRestoreSuccess, { modifierGroup }));
});

export const listMenuModifiers = asyncHandler(async (req: Request, res: Response) => {
  const { params, query } = getValidatedData<z.output<typeof v.listMenuModifiersSchema>>(res, ["params", "query"]);
  const result = await menuService.listMenuModifiers(getAuthenticatedEmployee(req), params.modifierGroupId, query);
  res.status(200).json(new ApiResponse(MENU_MESSAGES.modifiersListSuccess, result));
});
export const listDeletedMenuModifiers = asyncHandler(async (req: Request, res: Response) => {
  const { params, query } = getValidatedData<z.output<typeof v.listDeletedMenuModifiersSchema>>(res, ["params", "query"]);
  const result = await menuService.listDeletedMenuModifiers(getAuthenticatedEmployee(req), params.modifierGroupId, query);
  res.status(200).json(new ApiResponse(MENU_MESSAGES.modifiersListSuccess, result));
});
export const getMenuModifierById = asyncHandler(async (req: Request, res: Response) => {
  const { params } = getValidatedData<z.output<typeof v.menuModifierIdParamSchema>>(res, ["params"]);
  const modifier = await menuService.getMenuModifierById(getAuthenticatedEmployee(req), params.id);
  res.status(200).json(new ApiResponse(MENU_MESSAGES.modifierGetSuccess, { modifier }));
});
export const createMenuModifier = asyncHandler(async (req: Request, res: Response) => {
  const { params, body } = getValidatedData<z.output<typeof v.createMenuModifierSchema>>(res, ["params", "body"]);
  const modifier = await menuService.createMenuModifier(getAuthenticatedEmployee(req), params.modifierGroupId, body);
  res.status(201).json(new ApiResponse(MENU_MESSAGES.modifierCreateSuccess, { modifier }));
});
export const updateMenuModifier = asyncHandler(async (req: Request, res: Response) => {
  const { params, body } = getValidatedData<z.output<typeof v.updateMenuModifierSchema>>(res, ["params", "body"]);
  const modifier = await menuService.updateMenuModifier(getAuthenticatedEmployee(req), params.id, body);
  res.status(200).json(new ApiResponse(MENU_MESSAGES.modifierUpdateSuccess, { modifier }));
});
export const updateMenuModifierAvailability = asyncHandler(async (req: Request, res: Response) => {
  const { params, body } = getValidatedData<z.output<typeof v.updateMenuModifierAvailabilitySchema>>(res, ["params", "body"]);
  const modifier = await menuService.updateMenuModifierAvailability(getAuthenticatedEmployee(req), params.id, body);
  res.status(200).json(new ApiResponse(MENU_MESSAGES.modifierAvailabilitySuccess, { modifier }));
});
export const deleteMenuModifier = asyncHandler(async (req: Request, res: Response) => {
  const { params } = getValidatedData<z.output<typeof v.menuModifierIdParamSchema>>(res, ["params"]);
  await menuService.deleteMenuModifier(getAuthenticatedEmployee(req), params.id);
  res.status(200).json(new ApiResponse(MENU_MESSAGES.modifierDeleteSuccess, { deleted: true }));
});
export const restoreMenuModifier = asyncHandler(async (req: Request, res: Response) => {
  const { params } = getValidatedData<z.output<typeof v.restoreMenuModifierSchema>>(res, ["params"]);
  const modifier = await menuService.restoreMenuModifier(getAuthenticatedEmployee(req), params.id);
  res.status(200).json(new ApiResponse(MENU_MESSAGES.modifierRestoreSuccess, { modifier }));
});
