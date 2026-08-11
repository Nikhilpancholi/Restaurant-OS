export const CUSTOMER_MESSAGES = {
  listSuccess: "Customers fetched successfully",
  getSuccess: "Customer fetched successfully",
  createSuccess: "Customer created successfully",
  updateSuccess: "Customer updated successfully",
  deleteSuccess: "Customer deleted successfully",
  restoreSuccess: "Customer restored successfully",
} as const;

export const CUSTOMER_ROLES = {
  ADMIN: "ADMIN",
  MANAGER: "MANAGER",
  WAITER: "WAITER",
  CASHIER: "CASHIER",
  CHEF: "CHEF",
} as const;

export const CUSTOMER_ACCESS = {
  READ: [
    CUSTOMER_ROLES.ADMIN,
    CUSTOMER_ROLES.MANAGER,
    CUSTOMER_ROLES.WAITER,
    CUSTOMER_ROLES.CASHIER,
  ],
  WRITE: [
    CUSTOMER_ROLES.ADMIN,
    CUSTOMER_ROLES.MANAGER,
    CUSTOMER_ROLES.WAITER,
    CUSTOMER_ROLES.CASHIER,
  ],
  DELETE: [CUSTOMER_ROLES.ADMIN, CUSTOMER_ROLES.MANAGER],
  RESTORE: [CUSTOMER_ROLES.ADMIN, CUSTOMER_ROLES.MANAGER],
} as const;

export const CUSTOMER_PAGINATION = {
  DEFAULT_PAGE: 1,
  DEFAULT_LIMIT: 20,
  MAX_LIMIT: 100,
} as const;

export const CUSTOMER_LIMITS = {
  NAME_MAX_LENGTH: 120,
  PHONE_MIN_LENGTH: 7,
  PHONE_MAX_LENGTH: 20,
  SEARCH_MAX_LENGTH: 100,
} as const;
