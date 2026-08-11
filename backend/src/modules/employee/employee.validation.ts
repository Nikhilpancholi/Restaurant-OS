import { z } from "zod";

import { EMPLOYEE_PAGINATION } from "./employee.constants";

const optionalTrimmedString = z.string().trim().min(1);

const optionalNullablePhone = z
  .union([z.string().trim().min(1), z.null()])
  .optional();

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

export const employeeIdParamSchema = z.object({
  params: z.object({
    id: z.string().trim().min(1, "Employee ID is required"),
  }),
});

export const listEmployeesSchema = z.object({
  query: z.object({
    page: z.coerce
      .number()
      .int()
      .min(1)
      .max(100000)
      .optional()
      .default(EMPLOYEE_PAGINATION.DEFAULT_PAGE),
    limit: z.coerce
      .number()
      .int()
      .min(1)
      .max(EMPLOYEE_PAGINATION.MAX_LIMIT)
      .optional()
      .default(EMPLOYEE_PAGINATION.DEFAULT_LIMIT),
    search: z.string().trim().min(1).optional(),
    roleId: z.string().trim().min(1).optional(),
    isActive: booleanFromQuery.optional(),
  }),
});

export const createEmployeeSchema = z.object({
  body: z.object({
    name: optionalTrimmedString,
    email: z.string().trim().email("Please provide a valid email address"),
    password: z.string().min(8, "Password must be at least 8 characters long"),
    roleId: z.string().trim().min(1, "Role ID is required"),
    phone: optionalNullablePhone,
    isActive: z.boolean().optional(),
  }),
});

export const updateEmployeeSchema = z.object({
  params: z.object({
    id: z.string().trim().min(1, "Employee ID is required"),
  }),
  body: z
    .object({
      name: optionalTrimmedString.optional(),
      email: z.string().trim().email("Please provide a valid email address").optional(),
      roleId: z.string().trim().min(1, "Role ID is required").optional(),
      phone: optionalNullablePhone,
    })
    .refine(
      (data) => Object.values(data).some((value) => value !== undefined),
      {
        message: "At least one field is required",
      }
    ),
});

export const statusEmployeeSchema = z.object({
  params: z.object({
    id: z.string().trim().min(1, "Employee ID is required"),
  }),
  body: z.object({
    isActive: z.boolean(),
  }),
});
