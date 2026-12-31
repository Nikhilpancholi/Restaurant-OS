export const EMPLOYEE_MESSAGES = {
  assignableRolesSuccess: "Assignable roles fetched successfully",
  listSuccess: "Employees fetched successfully",
  getSuccess: "Employee fetched successfully",
  createSuccess: "Employee created successfully",
  updateSuccess: "Employee updated successfully",
  statusSuccess: "Employee status updated successfully",
} as const;

export const EMPLOYEE_ROLES = {
  ADMIN: "ADMIN",
  MANAGER: "MANAGER",
} as const;

export const EMPLOYEE_PAGINATION = {
  DEFAULT_PAGE: 1,
  DEFAULT_LIMIT: 10,
  MAX_LIMIT: 100,
} as const;
