import { z } from "zod";

import { CUSTOMER_LIMITS, CUSTOMER_PAGINATION } from "./customer.constants";

const phonePattern = /^\+?[1-9]\d{6,14}$/;

const phoneSchema = z.preprocess((value) => {
  if (typeof value !== "string") {
    return value;
  }

  return value.trim().replace(/[\s()-]/g, "");
}, z.string().regex(phonePattern, "Please provide a valid phone number"));

const trimmedNameSchema = z
  .string()
  .trim()
  .min(1, "Customer name is required")
  .max(CUSTOMER_LIMITS.NAME_MAX_LENGTH, "Customer name is too long");

export const customerIdParamSchema = z.object({
  params: z
    .object({
      id: z.string().trim().min(1, "Customer ID is required"),
    })
    .strict(),
  body: z.object({}).strict().optional(),
  query: z.object({}).strict().optional(),
}).strict();

export const listCustomersSchema = z.object({
  body: z.object({}).strict().optional(),
  params: z.object({}).strict().optional(),
  query: z
    .object({
      page: z.coerce
        .number()
        .int()
        .min(1)
        .max(100000)
        .optional()
        .default(CUSTOMER_PAGINATION.DEFAULT_PAGE),
      limit: z.coerce
        .number()
        .int()
        .min(1)
        .max(CUSTOMER_PAGINATION.MAX_LIMIT)
        .optional()
        .default(CUSTOMER_PAGINATION.DEFAULT_LIMIT),
      search: z
        .string()
        .trim()
        .min(1)
        .max(CUSTOMER_LIMITS.SEARCH_MAX_LENGTH)
        .optional(),
    })
    .strict(),
}).strict();

export const deletedCustomersSchema = listCustomersSchema;

export const createCustomerSchema = z.object({
  body: z
    .object({
      name: trimmedNameSchema,
      phone: phoneSchema.optional(),
      email: z.string().trim().email("Please provide a valid email address").optional(),
    })
    .strict(),
  params: z.object({}).strict().optional(),
  query: z.object({}).strict().optional(),
}).strict();

export const updateCustomerSchema = z.object({
  params: z
    .object({
      id: z.string().trim().min(1, "Customer ID is required"),
    })
    .strict(),
  body: z
    .object({
      name: trimmedNameSchema.optional(),
      phone: phoneSchema.optional(),
      email: z.string().trim().email("Please provide a valid email address").optional(),
    })
    .strict()
    .refine((data) => Object.values(data).some((value) => value !== undefined), {
      message: "At least one field is required",
    }),
  query: z.object({}).strict().optional(),
}).strict();

export const restoreCustomerSchema = customerIdParamSchema;
