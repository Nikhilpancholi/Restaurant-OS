import { z } from "zod";

const optionalStrictObject = z.object({}).strict().optional();

export const ORDER_TYPES = ["DINE_IN", "TAKEAWAY", "DELIVERY"] as const;
export const ORDER_STATUSES = [
  "PENDING",
  "ACCEPTED",
  "PREPARING",
  "READY",
  "SERVED",
  "COMPLETED",
  "CANCELLED",
] as const;
export const ORDER_LIST_STATUSES = [...ORDER_STATUSES, "PAID"] as const;

export const orderTypeSchema = z.enum(ORDER_TYPES);
export const orderStatusSchema = z.enum(ORDER_STATUSES);
export const orderListStatusSchema = z.enum(ORDER_LIST_STATUSES);

const nonEmptyStringSchema = (fieldName: string) =>
  z.string().trim().min(1, `${fieldName} is required`);

export const listOrdersSchema = z.object({
  params: optionalStrictObject,
  body: optionalStrictObject,
  query: z.object({
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    status: orderListStatusSchema.optional(),
    orderType: orderTypeSchema.optional(),
    tableId: nonEmptyStringSchema("Table ID").optional(),
    customerId: nonEmptyStringSchema("Customer ID").optional(),
    employeeId: nonEmptyStringSchema("Employee ID").optional(),
  }).strict(),
}).strict();

export const listDeletedOrdersSchema = z.object({
  params: optionalStrictObject,
  body: optionalStrictObject,
  query: z.object({
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    search: z.string().trim().min(1).max(128).optional(),
    status: orderListStatusSchema.optional(),
    orderType: orderTypeSchema.optional(),
    tableId: nonEmptyStringSchema("Table ID").optional(),
    customerId: nonEmptyStringSchema("Customer ID").optional(),
    employeeId: nonEmptyStringSchema("Employee ID").optional(),
  }).strict(),
}).strict();

export const orderItemInputSchema = z
  .object({
    variantId: nonEmptyStringSchema("Variant ID"),
    quantity: z.number().int().min(1, "Quantity must be at least 1"),
    modifierIds: z
      .array(z.string().trim().min(1, "Modifier ID is required"))
      .default([])
      .refine((ids) => new Set(ids).size === ids.length, {
        message: "Modifier IDs must be unique",
        path: ["modifierIds"],
      }),
    notes: z.string().trim().optional(),
  })
  .strict();

export const orderIdParamSchema = z
  .object({
    params: z
      .object({
        id: nonEmptyStringSchema("Order ID"),
      })
      .strict(),
    body: optionalStrictObject,
    query: optionalStrictObject,
  })
  .strict();

export const createOrderBodySchema = z
  .object({
    orderType: orderTypeSchema,
    tableId: z.string().trim().min(1, "Table ID is required").nullish().optional(),
    customerId: z.string().trim().min(1, "Customer ID is required").optional(),
    items: z.array(orderItemInputSchema).min(1, "At least one item is required"),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.orderType === "DINE_IN") {
      if (!data.tableId || data.tableId.trim() === "") {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["tableId"],
          message: "Table ID is required for dine-in orders",
        });
      }
      return;
    }

    if (data.tableId !== undefined && data.tableId !== null && data.tableId.trim() !== "") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["tableId"],
        message: "Table ID must be absent for takeaway and delivery orders",
      });
    }
  });

export const createOrderSchema = z
  .object({
    body: createOrderBodySchema,
    params: optionalStrictObject,
    query: optionalStrictObject,
  })
  .strict();

export const updateOrderBodySchema = z
  .object({
    items: z.array(orderItemInputSchema).min(1, "At least one item is required").optional(),
  })
  .strict()
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    message: "At least one field is required",
  });

export const updateOrderSchema = z
  .object({
    params: z
      .object({
        id: nonEmptyStringSchema("Order ID"),
      })
      .strict(),
    body: updateOrderBodySchema,
    query: optionalStrictObject,
  })
  .strict();

export const updateOrderStatusBodySchema = z
  .object({
    status: orderStatusSchema,
  })
  .strict();

export const updateOrderStatusSchema = z
  .object({
    params: z
      .object({
        id: nonEmptyStringSchema("Order ID"),
      })
      .strict(),
    body: updateOrderStatusBodySchema,
    query: optionalStrictObject,
  })
  .strict();

export const restoreOrderSchema = orderIdParamSchema;
