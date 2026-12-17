import type { z } from "zod";

import type { RequestAuthenticatedEmployee } from "../auth/auth.types";
import {
  kitchenTicketItemStatusSchema,
  kitchenTicketStatusSchema,
  listKitchenTicketsSchema,
  updateKitchenTicketItemStatusSchema,
  updateKitchenTicketStatusSchema,
} from "./kitchen.validation";

export type KitchenActor = RequestAuthenticatedEmployee;
export type KitchenTicketStatus = z.infer<typeof kitchenTicketStatusSchema>;
export type KitchenTicketItemStatus = z.infer<typeof kitchenTicketItemStatusSchema>;
export type ListKitchenTicketsInput = z.infer<typeof listKitchenTicketsSchema>["query"];
export type UpdateKitchenTicketStatusInput = z.infer<typeof updateKitchenTicketStatusSchema>["body"];
export type UpdateKitchenTicketItemStatusInput = z.infer<typeof updateKitchenTicketItemStatusSchema>["body"];
