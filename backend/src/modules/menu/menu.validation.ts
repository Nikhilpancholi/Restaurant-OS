import { z } from "zod";

import {
  MENU_CATEGORY_ACCESS,
  MENU_ITEM_STATUSES,
  MENU_LIMITS,
  MENU_PAGINATION,
} from "./menu.constants";

const optionalStrictObject = z.object({}).strict().optional();

const booleanFromQuery = z.preprocess((value) => {
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();

    if (normalized === "true" || normalized === "1") {
      return true;
    }

    if (normalized === "false" || normalized === "0") {
      return false;
    }
  }

  return value;
}, z.boolean());

const trimmedText = (maxLength: number, requiredMessage: string) =>
  z
    .string()
    .trim()
    .min(1, requiredMessage)
    .max(maxLength);

const categoryNameSchema = trimmedText(
  MENU_LIMITS.CATEGORY_NAME_MAX_LENGTH,
  "Menu category name is required"
);

const itemNameSchema = trimmedText(
  MENU_LIMITS.ITEM_NAME_MAX_LENGTH,
  "Menu item name is required"
);

const variantNameSchema = trimmedText(
  MENU_LIMITS.VARIANT_NAME_MAX_LENGTH,
  "Menu variant name is required"
);

const modifierGroupNameSchema = trimmedText(
  MENU_LIMITS.MODIFIER_GROUP_NAME_MAX_LENGTH,
  "Menu modifier group name is required"
);

const modifierNameSchema = trimmedText(
  MENU_LIMITS.MODIFIER_GROUP_NAME_MAX_LENGTH,
  "Menu modifier name is required"
);

const modifierPriceAdjustmentSchema = z
  .union([
    z.number().finite("Price adjustment must be a valid number").min(-999999999, "Price adjustment is out of range"),
    z
      .string()
      .trim()
      .regex(/^-?\d+(\.\d{1,2})?$/, "Price adjustment must be a valid monetary value"),
  ])
  .transform((value) => (typeof value === "string" ? Number(value) : value));

const priceSchema = z.coerce
  .number()
  .finite("Price must be a valid number")
  .min(0, "Price must be greater than or equal to 0");

const statusSchema = z.enum(MENU_ITEM_STATUSES);

export const menuCategoryIdParamSchema = z.object({
  params: z
    .object({
      id: z.string().trim().min(1, "Menu category ID is required"),
    })
    .strict(),
  body: optionalStrictObject,
  query: optionalStrictObject,
}).strict();

export const menuItemIdParamSchema = z.object({
  params: z
    .object({
      id: z.string().trim().min(1, "Menu item ID is required"),
    })
    .strict(),
  body: optionalStrictObject,
  query: optionalStrictObject,
}).strict();

export const menuItemVariantsParamSchema = z.object({
  params: z
    .object({
      menuItemId: z.string().trim().min(1, "Menu item ID is required"),
    })
    .strict(),
  body: optionalStrictObject,
  query: optionalStrictObject,
}).strict();

export const menuItemModifierGroupsParamSchema = z.object({
  params: z
    .object({
      menuItemId: z.string().trim().min(1, "Menu item ID is required"),
    })
    .strict(),
  body: optionalStrictObject,
  query: optionalStrictObject,
}).strict();

export const menuVariantIdParamSchema = z.object({
  params: z
    .object({
      id: z.string().trim().min(1, "Menu variant ID is required"),
    })
    .strict(),
  body: optionalStrictObject,
  query: optionalStrictObject,
}).strict();

export const menuModifierGroupIdParamSchema = z.object({
  params: z
    .object({
      id: z.string().trim().min(1, "Menu modifier group ID is required"),
    })
    .strict(),
  body: optionalStrictObject,
  query: optionalStrictObject,
}).strict();

export const menuModifierIdParamSchema = z.object({
  params: z
    .object({
      id: z.string().trim().min(1, "Menu modifier ID is required"),
    })
    .strict(),
  body: optionalStrictObject,
  query: optionalStrictObject,
}).strict();

export const menuModifierGroupIdInPathSchema = z.object({
  params: z
    .object({
      modifierGroupId: z.string().trim().min(1, "Menu modifier group ID is required"),
    })
    .strict(),
  body: optionalStrictObject,
  query: optionalStrictObject,
}).strict();

export const listMenuCategoriesSchema = z.object({
  body: optionalStrictObject,
  params: optionalStrictObject,
  query: z
    .object({
      page: z.coerce
        .number()
        .int()
        .min(1)
        .max(100000)
        .optional()
        .default(MENU_PAGINATION.DEFAULT_PAGE),
      limit: z.coerce
        .number()
        .int()
        .min(1)
        .max(MENU_PAGINATION.MAX_LIMIT)
        .optional()
        .default(MENU_PAGINATION.DEFAULT_LIMIT),
      search: z.string().trim().min(1).max(MENU_LIMITS.SEARCH_MAX_LENGTH).optional(),
      isActive: booleanFromQuery.optional(),
    })
    .strict(),
}).strict();

export const deletedMenuCategoriesSchema = listMenuCategoriesSchema;

export const createMenuCategorySchema = z.object({
  body: z
    .object({
      name: categoryNameSchema,
      description: z.string().trim().max(MENU_LIMITS.DESCRIPTION_MAX_LENGTH).optional(),
      displayOrder: z.coerce.number().int().min(0).optional().default(0),
      isActive: z.boolean().optional().default(true),
    })
    .strict(),
  params: optionalStrictObject,
  query: optionalStrictObject,
}).strict();

export const updateMenuCategorySchema = z.object({
  params: z
    .object({
      id: z.string().trim().min(1, "Menu category ID is required"),
    })
    .strict(),
  body: z
    .object({
      name: categoryNameSchema.optional(),
      description: z.string().trim().max(MENU_LIMITS.DESCRIPTION_MAX_LENGTH).optional(),
      displayOrder: z.coerce.number().int().min(0).optional(),
      isActive: z.boolean().optional(),
    })
    .strict()
    .refine((data) => Object.values(data).some((value) => value !== undefined), {
      message: "At least one field is required",
    }),
  query: optionalStrictObject,
}).strict();

export const restoreMenuCategorySchema = menuCategoryIdParamSchema;

export const listMenuItemsSchema = z.object({
  body: optionalStrictObject,
  params: optionalStrictObject,
  query: z
    .object({
      page: z.coerce
        .number()
        .int()
        .min(1)
        .max(100000)
        .optional()
        .default(MENU_PAGINATION.DEFAULT_PAGE),
      limit: z.coerce
        .number()
        .int()
        .min(1)
        .max(MENU_PAGINATION.MAX_LIMIT)
        .optional()
        .default(MENU_PAGINATION.DEFAULT_LIMIT),
      search: z.string().trim().min(1).max(MENU_LIMITS.SEARCH_MAX_LENGTH).optional(),
      categoryId: z.string().trim().min(1).optional(),
      isAvailable: booleanFromQuery.optional(),
    })
    .strict(),
}).strict();

export const deletedMenuItemsSchema = listMenuItemsSchema;

export const createMenuItemSchema = z.object({
  body: z
    .object({
      categoryId: z.string().trim().min(1, "Menu category ID is required"),
      name: itemNameSchema,
      description: z.string().trim().max(MENU_LIMITS.DESCRIPTION_MAX_LENGTH).optional(),
      isAvailable: z.boolean().optional().default(true),
    })
    .strict(),
  params: optionalStrictObject,
  query: optionalStrictObject,
}).strict();

export const updateMenuItemSchema = z.object({
  params: z
    .object({
      id: z.string().trim().min(1, "Menu item ID is required"),
    })
    .strict(),
  body: z
    .object({
      categoryId: z.string().trim().min(1, "Menu category ID is required").optional(),
      name: itemNameSchema.optional(),
      description: z.string().trim().max(MENU_LIMITS.DESCRIPTION_MAX_LENGTH).optional(),
    })
    .strict()
    .refine((data) => Object.values(data).some((value) => value !== undefined), {
      message: "At least one field is required",
    }),
  query: optionalStrictObject,
}).strict();

export const updateMenuItemAvailabilitySchema = z.object({
  params: z
    .object({
      id: z.string().trim().min(1, "Menu item ID is required"),
    })
    .strict(),
  body: z
    .object({
      isAvailable: z.boolean(),
    })
    .strict(),
  query: optionalStrictObject,
}).strict();

export const restoreMenuItemSchema = menuItemIdParamSchema;

export const listMenuVariantsSchema = z.object({
  body: optionalStrictObject,
  params: z
    .object({
      menuItemId: z.string().trim().min(1, "Menu item ID is required"),
    })
    .strict(),
  query: z
    .object({
      page: z.coerce
        .number()
        .int()
        .min(1)
        .max(100000)
        .optional()
        .default(MENU_PAGINATION.DEFAULT_PAGE),
      limit: z.coerce
        .number()
        .int()
        .min(1)
        .max(MENU_PAGINATION.MAX_LIMIT)
        .optional()
        .default(MENU_PAGINATION.DEFAULT_LIMIT),
    })
    .strict(),
}).strict();

export const listDeletedMenuVariantsSchema = z.object({
  body: optionalStrictObject,
  params: z.object({
    menuItemId: z.string().trim().min(1, "Menu item ID is required"),
  }).strict(),
  query: z.object({
    page: z.coerce.number().int().min(1).max(100000).optional().default(MENU_PAGINATION.DEFAULT_PAGE),
    limit: z.coerce.number().int().min(1).max(MENU_PAGINATION.MAX_LIMIT).optional().default(MENU_PAGINATION.DEFAULT_LIMIT),
    search: z.string().trim().min(1).max(MENU_LIMITS.SEARCH_MAX_LENGTH).optional(),
  }).strict(),
}).strict();

export const createMenuVariantSchema = z.object({
  body: z
    .object({
      name: variantNameSchema,
      price: priceSchema,
      isDefault: z.boolean().optional().default(false),
    })
    .strict(),
  params: z
    .object({
      menuItemId: z.string().trim().min(1, "Menu item ID is required"),
    })
    .strict(),
  query: optionalStrictObject,
}).strict();

const modifierGroupSelectionSchema = z
  .object({
    minSelect: z.coerce.number().int().min(0, "Min select must be greater than or equal to 0"),
    maxSelect: z.coerce.number().int().min(0, "Max select must be greater than or equal to 0"),
  })
  .refine((data) => data.maxSelect >= data.minSelect, {
    message: "Max select must be greater than or equal to min select",
    path: ["maxSelect"],
  });

export const listMenuModifierGroupsSchema = z.object({
  body: optionalStrictObject,
  params: z
    .object({
      menuItemId: z.string().trim().min(1, "Menu item ID is required"),
    })
    .strict(),
  query: z
    .object({
      page: z.coerce
        .number()
        .int()
        .min(1)
        .max(100000)
        .optional()
        .default(MENU_PAGINATION.DEFAULT_PAGE),
      limit: z.coerce
        .number()
        .int()
        .min(1)
        .max(MENU_PAGINATION.MAX_LIMIT)
        .optional()
        .default(MENU_PAGINATION.DEFAULT_LIMIT),
    })
    .strict(),
}).strict();

export const listDeletedMenuModifierGroupsSchema = z.object({
  body: optionalStrictObject,
  params: z.object({
    menuItemId: z.string().trim().min(1, "Menu item ID is required"),
  }).strict(),
  query: z.object({
    page: z.coerce.number().int().min(1).max(100000).optional().default(MENU_PAGINATION.DEFAULT_PAGE),
    limit: z.coerce.number().int().min(1).max(MENU_PAGINATION.MAX_LIMIT).optional().default(MENU_PAGINATION.DEFAULT_LIMIT),
    search: z.string().trim().min(1).max(MENU_LIMITS.SEARCH_MAX_LENGTH).optional(),
  }).strict(),
}).strict();

export const createMenuModifierGroupSchema = z.object({
  body: z
    .object({
      name: modifierGroupNameSchema,
      isRequired: z.boolean().optional().default(false),
      minSelect: z.coerce
        .number()
        .int()
        .min(0, "Min select must be greater than or equal to 0")
        .optional()
        .default(0),
      maxSelect: z.coerce
        .number()
        .int()
        .min(0, "Max select must be greater than or equal to 0")
        .optional()
        .default(1),
    })
    .strict()
    .refine((data) => data.maxSelect >= data.minSelect, {
      message: "Max select must be greater than or equal to min select",
      path: ["maxSelect"],
    }),
  params: z
    .object({
      menuItemId: z.string().trim().min(1, "Menu item ID is required"),
    })
    .strict(),
  query: optionalStrictObject,
}).strict();

export const updateMenuModifierGroupSchema = z.object({
  params: z
    .object({
      id: z.string().trim().min(1, "Menu modifier group ID is required"),
    })
    .strict(),
  body: z
    .object({
      name: modifierGroupNameSchema.optional(),
      isRequired: z.boolean().optional(),
      minSelect: z.coerce
        .number()
        .int()
        .min(0, "Min select must be greater than or equal to 0")
        .optional(),
      maxSelect: z.coerce
        .number()
        .int()
        .min(0, "Max select must be greater than or equal to 0")
        .optional(),
    })
    .strict()
    .refine((data) => Object.values(data).some((value) => value !== undefined), {
      message: "At least one field is required",
    })
    .refine((data) => {
      if (data.minSelect !== undefined && data.maxSelect !== undefined) {
        return data.maxSelect >= data.minSelect;
      }

      return true;
    }, {
      message: "Max select must be greater than or equal to min select",
      path: ["maxSelect"],
    }),
  query: optionalStrictObject,
}).strict();

export const restoreMenuModifierGroupSchema = menuModifierGroupIdParamSchema;

export const listMenuModifiersSchema = z.object({
  body: optionalStrictObject,
  params: z
    .object({
      modifierGroupId: z.string().trim().min(1, "Menu modifier group ID is required"),
    })
    .strict(),
  query: z
    .object({
      page: z.coerce
        .number()
        .int()
        .min(1)
        .max(100000)
        .optional()
        .default(MENU_PAGINATION.DEFAULT_PAGE),
      limit: z.coerce
        .number()
        .int()
        .min(1)
        .max(MENU_PAGINATION.MAX_LIMIT)
        .optional()
        .default(MENU_PAGINATION.DEFAULT_LIMIT),
    })
    .strict(),
}).strict();

export const listDeletedMenuModifiersSchema = z.object({
  body: optionalStrictObject,
  params: z.object({
    modifierGroupId: z.string().trim().min(1, "Menu modifier group ID is required"),
  }).strict(),
  query: z.object({
    page: z.coerce.number().int().min(1).max(100000).optional().default(MENU_PAGINATION.DEFAULT_PAGE),
    limit: z.coerce.number().int().min(1).max(MENU_PAGINATION.MAX_LIMIT).optional().default(MENU_PAGINATION.DEFAULT_LIMIT),
    search: z.string().trim().min(1).max(MENU_LIMITS.SEARCH_MAX_LENGTH).optional(),
  }).strict(),
}).strict();

export const createMenuModifierSchema = z.object({
  body: z
    .object({
      name: modifierNameSchema,
      priceAdjustment: modifierPriceAdjustmentSchema.optional().default(0),
      isAvailable: z.boolean().optional().default(true),
    })
    .strict(),
  params: z
    .object({
      modifierGroupId: z.string().trim().min(1, "Menu modifier group ID is required"),
    })
    .strict(),
  query: optionalStrictObject,
}).strict();

export const updateMenuModifierSchema = z.object({
  params: z
    .object({
      id: z.string().trim().min(1, "Menu modifier ID is required"),
    })
    .strict(),
  body: z
    .object({
      name: modifierNameSchema.optional(),
      priceAdjustment: modifierPriceAdjustmentSchema.optional(),
      isAvailable: z.boolean().optional(),
    })
    .strict()
    .refine((data) => Object.values(data).some((value) => value !== undefined), {
      message: "At least one field is required",
    }),
  query: optionalStrictObject,
}).strict();

export const updateMenuModifierAvailabilitySchema = z.object({
  params: z
    .object({
      id: z.string().trim().min(1, "Menu modifier ID is required"),
    })
    .strict(),
  body: z
    .object({
      isAvailable: z.boolean(),
    })
    .strict(),
  query: optionalStrictObject,
}).strict();

export const restoreMenuModifierSchema = menuModifierIdParamSchema;

export const updateMenuVariantSchema = z.object({
  params: z
    .object({
      id: z.string().trim().min(1, "Menu variant ID is required"),
    })
    .strict(),
  body: z
    .object({
      name: variantNameSchema.optional(),
      price: priceSchema.optional(),
      isDefault: z.boolean().optional(),
    })
    .strict()
    .refine((data) => Object.values(data).some((value) => value !== undefined), {
      message: "At least one field is required",
    }),
  query: optionalStrictObject,
}).strict();

export const restoreMenuVariantSchema = menuVariantIdParamSchema;
