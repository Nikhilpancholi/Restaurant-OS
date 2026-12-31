import { z } from "zod";

const optionalObject = z.object({}).strict().optional();
const id = z.string().trim().min(1);
const text = (name: string) => z.string().trim().min(1, `${name} is required`).max(191);
const money = z.string()
  .trim()
  .regex(/^\d+(?:\.\d{1,2})?$/, "Amount must be a decimal value with at most two places")
  .refine((value) => /[1-9]/.test(value), "Amount must be greater than 0");

export const discountListSchema = z.object({
  params: optionalObject,
  query: optionalObject,
  body: optionalObject,
}).strict();

export const invoiceListSchema = z.object({
  params: optionalObject,
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    status: z.enum(["OPEN", "PARTIALLY_PAID", "PAID", "VOID"]).optional(),
    orderType: z.enum(["DINE_IN", "TAKEAWAY", "DELIVERY"]).optional(),
    orderId: id.optional(),
    invoiceNumber: id.optional(),
    from: z.coerce.date().optional(),
    to: z.coerce.date().optional(),
  }).strict().refine(
    (query) => !query.from || !query.to || query.from <= query.to,
    { message: "The from date must be on or before the to date", path: ["from"] }
  ),
  body: optionalObject,
}).strict();

export const createInvoiceSchema = z.object({
  params: optionalObject,
  query: optionalObject,
  body: z.object({
    orderId: id,
    discountId: id.optional(),
    discountReason: text("Discount reason").optional(),
  }).strict().superRefine((body, ctx) => {
    if (body.discountId && !body.discountReason) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["discountReason"],
        message: "Discount reason is required",
      });
    }
    if (!body.discountId && body.discountReason) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["discountReason"],
        message: "A discount is required when providing a discount reason",
      });
    }
  }),
}).strict();

export const invoiceIdSchema = z.object({
  params: z.object({ id: id }).strict(),
  query: optionalObject,
  body: optionalObject,
}).strict();

export const invoiceByOrderIdSchema = z.object({
  params: z.object({ orderId: id }).strict(),
  query: optionalObject,
  body: optionalObject,
}).strict();

export const updateInvoiceSchema = z.object({
  params: z.object({ id: id }).strict(),
  query: optionalObject,
  body: z.object({
    discountId: id.nullable().optional(),
    discountReason: text("Discount reason").nullable().optional(),
  }).strict().refine(
    (value) => Object.keys(value).length > 0,
    "At least one field is required"
  ),
}).strict();

export const recordPaymentSchema = z.object({
  params: z.object({ id: id }).strict(),
  query: optionalObject,
  body: z.object({
    amount: money,
    method: z.enum(["CASH", "CARD", "UPI", "WALLET"]),
    idempotencyKey: text("Idempotency key").max(191),
    reference: z.string().trim().max(191).nullable().optional(),
  }).strict(),
}).strict();

export const voidInvoiceSchema = z.object({
  params: z.object({ id: id }).strict(),
  query: optionalObject,
  body: z.object({ reason: text("Void reason") }).strict(),
}).strict();

export const reissueInvoiceSchema = z.object({
  params: z.object({ id: id }).strict(),
  query: optionalObject,
  body: z.object({
    recoveryReason: text("Recovery reason"),
    discountId: id.optional(),
    discountReason: text("Discount reason").optional(),
  }).strict().superRefine((body, ctx) => {
    if (body.discountId && !body.discountReason) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["discountReason"],
        message: "Discount reason is required",
      });
    }
    if (!body.discountId && body.discountReason) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["discountReason"],
        message: "A discount is required when providing a discount reason",
      });
    }
  }),
}).strict();
