export const MENU_MESSAGES = {
  categoriesListSuccess: "Menu categories fetched successfully",
  categoryGetSuccess: "Menu category fetched successfully",
  categoryCreateSuccess: "Menu category created successfully",
  categoryUpdateSuccess: "Menu category updated successfully",
  categoryDeleteSuccess: "Menu category deleted successfully",
  categoryRestoreSuccess: "Menu category restored successfully",
  itemsListSuccess: "Menu items fetched successfully",
  itemGetSuccess: "Menu item fetched successfully",
  itemCreateSuccess: "Menu item created successfully",
  itemUpdateSuccess: "Menu item updated successfully",
  itemAvailabilitySuccess: "Menu item availability updated successfully",
  itemDeleteSuccess: "Menu item deleted successfully",
  itemRestoreSuccess: "Menu item restored successfully",
  variantsListSuccess: "Menu variants fetched successfully",
  variantGetSuccess: "Menu variant fetched successfully",
  variantCreateSuccess: "Menu variant created successfully",
  variantUpdateSuccess: "Menu variant updated successfully",
  variantDeleteSuccess: "Menu variant deleted successfully",
  variantRestoreSuccess: "Menu variant restored successfully",
  modifierGroupsListSuccess: "Menu modifier groups fetched successfully",
  modifierGroupGetSuccess: "Menu modifier group fetched successfully",
  modifierGroupCreateSuccess: "Menu modifier group created successfully",
  modifierGroupUpdateSuccess: "Menu modifier group updated successfully",
  modifierGroupDeleteSuccess: "Menu modifier group deleted successfully",
  modifierGroupRestoreSuccess: "Menu modifier group restored successfully",
  modifiersListSuccess: "Menu modifiers fetched successfully",
  modifierGetSuccess: "Menu modifier fetched successfully",
  modifierCreateSuccess: "Menu modifier created successfully",
  modifierUpdateSuccess: "Menu modifier updated successfully",
  modifierAvailabilitySuccess: "Menu modifier availability updated successfully",
  modifierDeleteSuccess: "Menu modifier deleted successfully",
  modifierRestoreSuccess: "Menu modifier restored successfully",
} as const;

export const MENU_ROLES = {
  ADMIN: "ADMIN",
  MANAGER: "MANAGER",
  WAITER: "WAITER",
  CASHIER: "CASHIER",
  CHEF: "CHEF",
} as const;

export const MENU_CATEGORY_ACCESS = {
  READ: [
    MENU_ROLES.ADMIN,
    MENU_ROLES.MANAGER,
    MENU_ROLES.WAITER,
    MENU_ROLES.CASHIER,
    MENU_ROLES.CHEF,
  ],
  CREATE: [MENU_ROLES.ADMIN, MENU_ROLES.MANAGER],
  UPDATE: [MENU_ROLES.ADMIN, MENU_ROLES.MANAGER],
  DELETE: [MENU_ROLES.ADMIN, MENU_ROLES.MANAGER],
  RESTORE: [MENU_ROLES.ADMIN, MENU_ROLES.MANAGER],
} as const;

export const MENU_ITEM_ACCESS = {
  READ: [
    MENU_ROLES.ADMIN,
    MENU_ROLES.MANAGER,
    MENU_ROLES.WAITER,
    MENU_ROLES.CASHIER,
    MENU_ROLES.CHEF,
  ],
  CREATE: [MENU_ROLES.ADMIN, MENU_ROLES.MANAGER],
  UPDATE: [MENU_ROLES.ADMIN, MENU_ROLES.MANAGER],
  AVAILABILITY: [
    MENU_ROLES.ADMIN,
    MENU_ROLES.MANAGER,
    MENU_ROLES.WAITER,
    MENU_ROLES.CHEF,
  ],
  DELETE: [MENU_ROLES.ADMIN, MENU_ROLES.MANAGER],
  RESTORE: [MENU_ROLES.ADMIN, MENU_ROLES.MANAGER],
} as const;

export const MENU_VARIANT_ACCESS = {
  READ: [
    MENU_ROLES.ADMIN,
    MENU_ROLES.MANAGER,
    MENU_ROLES.WAITER,
    MENU_ROLES.CASHIER,
    MENU_ROLES.CHEF,
  ],
  CREATE: [MENU_ROLES.ADMIN, MENU_ROLES.MANAGER],
  UPDATE: [MENU_ROLES.ADMIN, MENU_ROLES.MANAGER],
  DELETE: [MENU_ROLES.ADMIN, MENU_ROLES.MANAGER],
  RESTORE: [MENU_ROLES.ADMIN, MENU_ROLES.MANAGER],
} as const;

export const MENU_MODIFIER_GROUP_ACCESS = {
  READ: [
    MENU_ROLES.ADMIN,
    MENU_ROLES.MANAGER,
    MENU_ROLES.WAITER,
    MENU_ROLES.CASHIER,
    MENU_ROLES.CHEF,
  ],
  CREATE: [MENU_ROLES.ADMIN, MENU_ROLES.MANAGER],
  UPDATE: [MENU_ROLES.ADMIN, MENU_ROLES.MANAGER],
  DELETE: [MENU_ROLES.ADMIN, MENU_ROLES.MANAGER],
  RESTORE: [MENU_ROLES.ADMIN, MENU_ROLES.MANAGER],
} as const;

export const MENU_MODIFIER_ACCESS = {
  READ: [
    MENU_ROLES.ADMIN,
    MENU_ROLES.MANAGER,
    MENU_ROLES.WAITER,
    MENU_ROLES.CASHIER,
    MENU_ROLES.CHEF,
  ],
  CREATE: [MENU_ROLES.ADMIN, MENU_ROLES.MANAGER],
  UPDATE: [MENU_ROLES.ADMIN, MENU_ROLES.MANAGER],
  AVAILABILITY: [MENU_ROLES.ADMIN, MENU_ROLES.MANAGER, MENU_ROLES.WAITER, MENU_ROLES.CHEF],
  DELETE: [MENU_ROLES.ADMIN, MENU_ROLES.MANAGER],
  RESTORE: [MENU_ROLES.ADMIN, MENU_ROLES.MANAGER],
} as const;

export const MENU_PAGINATION = {
  DEFAULT_PAGE: 1,
  DEFAULT_LIMIT: 20,
  MAX_LIMIT: 100,
} as const;

export const MENU_LIMITS = {
  CATEGORY_NAME_MAX_LENGTH: 100,
  ITEM_NAME_MAX_LENGTH: 120,
  VARIANT_NAME_MAX_LENGTH: 120,
  MODIFIER_GROUP_NAME_MAX_LENGTH: 120,
  DESCRIPTION_MAX_LENGTH: 255,
  SEARCH_MAX_LENGTH: 100,
} as const;

export const MENU_ITEM_STATUSES = [
  "AVAILABLE",
  "OCCUPIED",
  "RESERVED",
  "CLEANING",
] as const;
