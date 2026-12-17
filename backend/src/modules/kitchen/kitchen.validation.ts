import { z } from "zod";

import {
  KITCHEN_ITEM_STATUSES,
  KITCHEN_TICKET_STATUSES,
} from "./kitchen.constants";

const nonEmptyString = (name: string) => z.string().trim().min(1, `${name} is required`);
const optionalStrictObject = z.object({}).strict().optional();

export const kitchenTicketStatusSchema = z.enum(KITCHEN_TICKET_STATUSES);
export const kitchenTicketItemStatusSchema = z.enum(KITCHEN_ITEM_STATUSES);

const ticketIdParams = z.object({ id: nonEmptyString("Ticket ID") }).strict();

export const listKitchenTicketsSchema = z.object({
  params: optionalStrictObject,
  body: optionalStrictObject,
  query: z.object({
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    status: kitchenTicketStatusSchema.optional(),
    orderType: z.enum(["DINE_IN", "TAKEAWAY", "DELIVERY"]).optional(),
    tableId: nonEmptyString("Table ID").optional(),
    ticketId: nonEmptyString("Ticket ID").optional(),
  }).strict(),
}).strict();

export const kitchenTicketIdSchema = z.object({
  params: ticketIdParams,
  body: optionalStrictObject,
  query: optionalStrictObject,
}).strict();

export const updateKitchenTicketStatusSchema = z.object({
  params: ticketIdParams,
  body: z.object({ status: kitchenTicketStatusSchema }).strict(),
  query: optionalStrictObject,
}).strict();

export const updateKitchenTicketItemStatusSchema = z.object({
  params: z.object({
    id: nonEmptyString("Ticket ID"),
    itemId: nonEmptyString("Item ID"),
  }).strict(),
  body: z.object({ status: kitchenTicketItemStatusSchema }).strict(),
  query: optionalStrictObject,
}).strict();
