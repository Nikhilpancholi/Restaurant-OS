import type { Request, Response } from "express";

import { AppError } from "../../shared/errors/AppError";
import { asyncHandler } from "../../shared/utils/asyncHandler";
import { ApiResponse } from "../../shared/utils/ApiResponse";

import { MENU_MESSAGES, MENU_PAGINATION } from "./menu.constants";
import { menuService } from "./menu.service";
import type {
  CreateMenuCategoryInput,
  CreateMenuItemInput,
  CreateMenuVariantInput,
  ListMenuCategoriesInput,
  ListMenuItemsInput,
  ListMenuVariantsInput,
  UpdateMenuCategoryInput,
  UpdateMenuItemAvailabilityInput,
  UpdateMenuItemInput,
  UpdateMenuVariantInput,
} from "./menu.types";

const getAuthenticatedEmployee = (req: Request) => {
  if (!req.authenticatedEmployee) {
    throw new AppError("Unauthorized", 401);
  }

  return req.authenticatedEmployee;
};

const firstQueryValue = (value: unknown): string | undefined => {
  if (Array.isArray(value)) {
    const firstValue = value[0];

    return typeof firstValue === "string" ? firstValue : undefined;
  }

  return typeof value === "string" ? value : undefined;
};

const parseBooleanQuery = (value: unknown): boolean | undefined => {
  if (value === undefined) {
    return undefined;
  }

  if (typeof value === "boolean") {
    return value;
  }

  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();

    if (normalized === "true" || normalized === "1") {
      return true;
    }

    if (normalized === "false" || normalized === "0") {
      return false;
    }
  }

  return undefined;
};

const parseListMenuCategoriesQuery = (
  query: Request["query"]
): ListMenuCategoriesInput => {
  const pageValue = firstQueryValue(query.page);
  const limitValue = firstQueryValue(query.limit);

  return {
    page: pageValue ? Number(pageValue) : MENU_PAGINATION.DEFAULT_PAGE,
    limit: limitValue ? Number(limitValue) : MENU_PAGINATION.DEFAULT_LIMIT,
    search: firstQueryValue(query.search)?.trim(),
    isActive: parseBooleanQuery(query.isActive),
  };
};

const parseListMenuItemsQuery = (query: Request["query"]): ListMenuItemsInput => {
  const pageValue = firstQueryValue(query.page);
  const limitValue = firstQueryValue(query.limit);

  return {
    page: pageValue ? Number(pageValue) : MENU_PAGINATION.DEFAULT_PAGE,
    limit: limitValue ? Number(limitValue) : MENU_PAGINATION.DEFAULT_LIMIT,
    search: firstQueryValue(query.search)?.trim(),
    categoryId: firstQueryValue(query.categoryId)?.trim(),
    isAvailable: parseBooleanQuery(query.isAvailable),
  };
};

const parseListMenuVariantsQuery = (query: Request["query"]): ListMenuVariantsInput => {
  const pageValue = firstQueryValue(query.page);
  const limitValue = firstQueryValue(query.limit);

  return {
    page: pageValue ? Number(pageValue) : MENU_PAGINATION.DEFAULT_PAGE,
    limit: limitValue ? Number(limitValue) : MENU_PAGINATION.DEFAULT_LIMIT,
  };
};

const parseIdParam = (value: unknown, message: string) => {
  const id = firstQueryValue(value);

  if (!id) {
    throw new AppError(message, 400);
  }

  return id;
};

const parseMenuItemIdParam = (value: unknown, message: string) => {
  const menuItemId = firstQueryValue(value);

  if (!menuItemId) {
    throw new AppError(message, 400);
  }

  return menuItemId;
};

export const listMenuCategories = asyncHandler(async (req: Request, res: Response) => {
  const actor = getAuthenticatedEmployee(req);
  const result = await menuService.listMenuCategories(
    actor,
    parseListMenuCategoriesQuery(req.query)
  );

  res.status(200).json(new ApiResponse(MENU_MESSAGES.categoriesListSuccess, result));
});

export const getMenuCategoryById = asyncHandler(async (req: Request, res: Response) => {
  const actor = getAuthenticatedEmployee(req);
  const categoryId = parseIdParam(req.params.id, "Menu category ID is required");

  const category = await menuService.getMenuCategoryById(actor, categoryId);

  res.status(200).json(
    new ApiResponse(MENU_MESSAGES.categoryGetSuccess, {
      category,
    })
  );
});

export const createMenuCategory = asyncHandler(async (req: Request, res: Response) => {
  const actor = getAuthenticatedEmployee(req);
  const payload = req.body as CreateMenuCategoryInput;
  const category = await menuService.createMenuCategory(actor, payload);

  res.status(201).json(
    new ApiResponse(MENU_MESSAGES.categoryCreateSuccess, {
      category,
    })
  );
});

export const updateMenuCategory = asyncHandler(async (req: Request, res: Response) => {
  const actor = getAuthenticatedEmployee(req);
  const payload = req.body as UpdateMenuCategoryInput;
  const categoryId = parseIdParam(req.params.id, "Menu category ID is required");

  const category = await menuService.updateMenuCategory(actor, categoryId, payload);

  res.status(200).json(
    new ApiResponse(MENU_MESSAGES.categoryUpdateSuccess, {
      category,
    })
  );
});

export const deleteMenuCategory = asyncHandler(async (req: Request, res: Response) => {
  const actor = getAuthenticatedEmployee(req);
  const categoryId = parseIdParam(req.params.id, "Menu category ID is required");

  await menuService.deleteMenuCategory(actor, categoryId);

  res.status(200).json(
    new ApiResponse(MENU_MESSAGES.categoryDeleteSuccess, {
      deleted: true,
    })
  );
});

export const restoreMenuCategory = asyncHandler(async (req: Request, res: Response) => {
  const actor = getAuthenticatedEmployee(req);
  const categoryId = parseIdParam(req.params.id, "Menu category ID is required");

  const category = await menuService.restoreMenuCategory(actor, categoryId);

  res.status(200).json(
    new ApiResponse(MENU_MESSAGES.categoryRestoreSuccess, {
      category,
    })
  );
});

export const listMenuItems = asyncHandler(async (req: Request, res: Response) => {
  const actor = getAuthenticatedEmployee(req);
  const result = await menuService.listMenuItems(actor, parseListMenuItemsQuery(req.query));

  res.status(200).json(new ApiResponse(MENU_MESSAGES.itemsListSuccess, result));
});

export const getMenuItemById = asyncHandler(async (req: Request, res: Response) => {
  const actor = getAuthenticatedEmployee(req);
  const itemId = parseIdParam(req.params.id, "Menu item ID is required");

  const item = await menuService.getMenuItemById(actor, itemId);

  res.status(200).json(
    new ApiResponse(MENU_MESSAGES.itemGetSuccess, {
      item,
    })
  );
});

export const createMenuItem = asyncHandler(async (req: Request, res: Response) => {
  const actor = getAuthenticatedEmployee(req);
  const payload = req.body as CreateMenuItemInput;
  const item = await menuService.createMenuItem(actor, payload);

  res.status(201).json(
    new ApiResponse(MENU_MESSAGES.itemCreateSuccess, {
      item,
    })
  );
});

export const updateMenuItem = asyncHandler(async (req: Request, res: Response) => {
  const actor = getAuthenticatedEmployee(req);
  const payload = req.body as UpdateMenuItemInput;
  const itemId = parseIdParam(req.params.id, "Menu item ID is required");

  const item = await menuService.updateMenuItem(actor, itemId, payload);

  res.status(200).json(
    new ApiResponse(MENU_MESSAGES.itemUpdateSuccess, {
      item,
    })
  );
});

export const updateMenuItemAvailability = asyncHandler(
  async (req: Request, res: Response) => {
    const actor = getAuthenticatedEmployee(req);
    const payload = req.body as UpdateMenuItemAvailabilityInput;
    const itemId = parseIdParam(req.params.id, "Menu item ID is required");

    const item = await menuService.updateMenuItemAvailability(actor, itemId, payload);

    res.status(200).json(
      new ApiResponse(MENU_MESSAGES.itemAvailabilitySuccess, {
        item,
      })
    );
  }
);

export const deleteMenuItem = asyncHandler(async (req: Request, res: Response) => {
  const actor = getAuthenticatedEmployee(req);
  const itemId = parseIdParam(req.params.id, "Menu item ID is required");

  await menuService.deleteMenuItem(actor, itemId);

  res.status(200).json(
    new ApiResponse(MENU_MESSAGES.itemDeleteSuccess, {
      deleted: true,
    })
  );
});

export const restoreMenuItem = asyncHandler(async (req: Request, res: Response) => {
  const actor = getAuthenticatedEmployee(req);
  const itemId = parseIdParam(req.params.id, "Menu item ID is required");

  const item = await menuService.restoreMenuItem(actor, itemId);

  res.status(200).json(
    new ApiResponse(MENU_MESSAGES.itemRestoreSuccess, {
      item,
    })
  );
});

export const listMenuVariants = asyncHandler(async (req: Request, res: Response) => {
  const actor = getAuthenticatedEmployee(req);
  const menuItemId = parseMenuItemIdParam(req.params.menuItemId, "Menu item ID is required");
  const result = await menuService.listMenuVariants(
    actor,
    menuItemId,
    parseListMenuVariantsQuery(req.query)
  );

  res.status(200).json(new ApiResponse(MENU_MESSAGES.variantsListSuccess, result));
});

export const getMenuVariantById = asyncHandler(async (req: Request, res: Response) => {
  const actor = getAuthenticatedEmployee(req);
  const variantId = parseIdParam(req.params.id, "Menu variant ID is required");

  const variant = await menuService.getMenuVariantById(actor, variantId);

  res.status(200).json(
    new ApiResponse(MENU_MESSAGES.variantGetSuccess, {
      variant,
    })
  );
});

export const createMenuVariant = asyncHandler(async (req: Request, res: Response) => {
  const actor = getAuthenticatedEmployee(req);
  const menuItemId = parseMenuItemIdParam(req.params.menuItemId, "Menu item ID is required");
  const payload = req.body as CreateMenuVariantInput;
  const variant = await menuService.createMenuVariant(actor, menuItemId, payload);

  res.status(201).json(
    new ApiResponse(MENU_MESSAGES.variantCreateSuccess, {
      variant,
    })
  );
});

export const updateMenuVariant = asyncHandler(async (req: Request, res: Response) => {
  const actor = getAuthenticatedEmployee(req);
  const payload = req.body as UpdateMenuVariantInput;
  const variantId = parseIdParam(req.params.id, "Menu variant ID is required");

  const variant = await menuService.updateMenuVariant(actor, variantId, payload);

  res.status(200).json(
    new ApiResponse(MENU_MESSAGES.variantUpdateSuccess, {
      variant,
    })
  );
});

export const deleteMenuVariant = asyncHandler(async (req: Request, res: Response) => {
  const actor = getAuthenticatedEmployee(req);
  const variantId = parseIdParam(req.params.id, "Menu variant ID is required");

  await menuService.deleteMenuVariant(actor, variantId);

  res.status(200).json(
    new ApiResponse(MENU_MESSAGES.variantDeleteSuccess, {
      deleted: true,
    })
  );
});

export const restoreMenuVariant = asyncHandler(async (req: Request, res: Response) => {
  const actor = getAuthenticatedEmployee(req);
  const variantId = parseIdParam(req.params.id, "Menu variant ID is required");

  const variant = await menuService.restoreMenuVariant(actor, variantId);

  res.status(200).json(
    new ApiResponse(MENU_MESSAGES.variantRestoreSuccess, {
      variant,
    })
  );
});
