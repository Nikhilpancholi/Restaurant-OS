import { z } from "zod";

import {
  DINING_TABLE_LIMITS,
  DINING_TABLE_PAGINATION,
  DINING_TABLE_STATUSES,
} from "./dining-table.constants";

const optionalStrictObject = z.object({}).strict().optional();

const trimmedField = (maxLength: number, requiredMessage: string) =>
  z
    .string()
    .trim()
    .min(1, requiredMessage)
    .max(maxLength);

const statusSchema = z.enum(DINING_TABLE_STATUSES);

export const diningTableIdParamSchema = z.object({
  params: z
    .object({
      id: z.string().trim().min(1, "Dining table ID is required"),
    })
    .strict(),
  body: optionalStrictObject,
  query: optionalStrictObject,
}).strict();

export const listDiningTablesSchema = z.object({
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
        .default(DINING_TABLE_PAGINATION.DEFAULT_PAGE),
      limit: z.coerce
        .number()
        .int()
        .min(1)
        .max(DINING_TABLE_PAGINATION.MAX_LIMIT)
        .optional()
        .default(DINING_TABLE_PAGINATION.DEFAULT_LIMIT),
      search: z
        .string()
        .trim()
        .min(1)
        .max(DINING_TABLE_LIMITS.SEARCH_MAX_LENGTH)
        .optional(),
      status: statusSchema.optional(),
      floor: z
        .string()
        .trim()
        .min(1)
        .max(DINING_TABLE_LIMITS.FLOOR_MAX_LENGTH)
        .optional(),
    })
    .strict(),
}).strict();

export const createDiningTableSchema = z.object({
  body: z
    .object({
      tableNumber: trimmedField(
        DINING_TABLE_LIMITS.TABLE_NUMBER_MAX_LENGTH,
        "Table number is required"
      ),
      floor: z.string().trim().max(DINING_TABLE_LIMITS.FLOOR_MAX_LENGTH).optional(),
      capacity: z.coerce
        .number()
        .int()
        .min(1, "Capacity must be at least 1")
        .max(DINING_TABLE_LIMITS.CAPACITY_MAX, "Capacity is too large"),
    })
    .strict(),
  params: optionalStrictObject,
  query: optionalStrictObject,
}).strict();

export const updateDiningTableSchema = z.object({
  params: z
    .object({
      id: z.string().trim().min(1, "Dining table ID is required"),
    })
    .strict(),
  body: z
    .object({
      tableNumber: trimmedField(
        DINING_TABLE_LIMITS.TABLE_NUMBER_MAX_LENGTH,
        "Table number is required"
      ).optional(),
      floor: z.string().trim().max(DINING_TABLE_LIMITS.FLOOR_MAX_LENGTH).optional(),
      capacity: z.coerce
        .number()
        .int()
        .min(1, "Capacity must be at least 1")
        .max(DINING_TABLE_LIMITS.CAPACITY_MAX, "Capacity is too large")
        .optional(),
    })
    .strict()
    .refine((data) => Object.values(data).some((value) => value !== undefined), {
      message: "At least one field is required",
    }),
  query: optionalStrictObject,
}).strict();

export const updateDiningTableStatusSchema = z.object({
  params: z
    .object({
      id: z.string().trim().min(1, "Dining table ID is required"),
    })
    .strict(),
  body: z
    .object({
      status: statusSchema,
    })
    .strict(),
  query: optionalStrictObject,
}).strict();

export const restoreDiningTableSchema = diningTableIdParamSchema;
