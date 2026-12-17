export const KITCHEN_ROLES = ["ADMIN", "MANAGER", "CHEF"] as const;

export const KITCHEN_TICKET_STATUSES = ["PENDING", "PREPARING", "READY"] as const;
export const KITCHEN_ITEM_STATUSES = ["PENDING", "PREPARING", "READY"] as const;

export const KITCHEN_PAGINATION = {
  DEFAULT_PAGE: 1,
  DEFAULT_LIMIT: 20,
  MAX_LIMIT: 100,
} as const;
