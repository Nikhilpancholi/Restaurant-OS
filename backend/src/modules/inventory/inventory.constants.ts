export const INVENTORY_ROLES = {
  ADMIN: "ADMIN",
  MANAGER: "MANAGER",
  CHEF: "CHEF",
  WAITER: "WAITER",
  CASHIER: "CASHIER",
} as const;

export const INVENTORY_ACCESS = {
  READ: Object.values(INVENTORY_ROLES),
  WRITE: [INVENTORY_ROLES.ADMIN, INVENTORY_ROLES.MANAGER],
} as const;

export const PURCHASE_ORDER_TRANSITIONS = {
  DRAFT: ["ORDERED", "CANCELLED"],
  ORDERED: ["RECEIVED", "CANCELLED"],
  RECEIVED: [],
  CANCELLED: [],
} as const;

export const INVENTORY_MESSAGES = {
  created: "Inventory record created successfully",
  updated: "Inventory record updated successfully",
  deleted: "Inventory record deleted successfully",
  restored: "Inventory record restored successfully",
  listed: "Inventory records fetched successfully",
  fetched: "Inventory record fetched successfully",
  stockAdjusted: "Stock adjusted successfully",
  stockWasted: "Wastage recorded successfully",
  purchaseReceived: "Purchase order received successfully",
};

export const INVENTORY_PAGINATION = { DEFAULT_PAGE: 1, DEFAULT_LIMIT: 20, MAX_LIMIT: 100 } as const;
