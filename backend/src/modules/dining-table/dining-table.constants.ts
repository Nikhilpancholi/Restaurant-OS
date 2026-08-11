export const DINING_TABLE_MESSAGES = {
  listSuccess: "Dining tables fetched successfully",
  getSuccess: "Dining table fetched successfully",
  createSuccess: "Dining table created successfully",
  updateSuccess: "Dining table updated successfully",
  statusSuccess: "Dining table status updated successfully",
  deleteSuccess: "Dining table deleted successfully",
  restoreSuccess: "Dining table restored successfully",
} as const;

export const DINING_TABLE_ROLES = {
  ADMIN: "ADMIN",
  MANAGER: "MANAGER",
  WAITER: "WAITER",
  CASHIER: "CASHIER",
  CHEF: "CHEF",
} as const;

export const DINING_TABLE_ACCESS = {
  READ: [
    DINING_TABLE_ROLES.ADMIN,
    DINING_TABLE_ROLES.MANAGER,
    DINING_TABLE_ROLES.WAITER,
    DINING_TABLE_ROLES.CASHIER,
    DINING_TABLE_ROLES.CHEF,
  ],
  CREATE: [DINING_TABLE_ROLES.ADMIN, DINING_TABLE_ROLES.MANAGER],
  UPDATE: [DINING_TABLE_ROLES.ADMIN, DINING_TABLE_ROLES.MANAGER],
  STATUS: [
    DINING_TABLE_ROLES.ADMIN,
    DINING_TABLE_ROLES.MANAGER,
    DINING_TABLE_ROLES.WAITER,
    DINING_TABLE_ROLES.CHEF,
  ],
  DELETE: [DINING_TABLE_ROLES.ADMIN, DINING_TABLE_ROLES.MANAGER],
  RESTORE: [DINING_TABLE_ROLES.ADMIN, DINING_TABLE_ROLES.MANAGER],
} as const;

export const DINING_TABLE_PAGINATION = {
  DEFAULT_PAGE: 1,
  DEFAULT_LIMIT: 20,
  MAX_LIMIT: 100,
} as const;

export const DINING_TABLE_LIMITS = {
  TABLE_NUMBER_MAX_LENGTH: 50,
  FLOOR_MAX_LENGTH: 50,
  SEARCH_MAX_LENGTH: 50,
  CAPACITY_MAX: 50,
} as const;

export const DINING_TABLE_STATUSES = [
  "AVAILABLE",
  "OCCUPIED",
  "RESERVED",
  "CLEANING",
] as const;
