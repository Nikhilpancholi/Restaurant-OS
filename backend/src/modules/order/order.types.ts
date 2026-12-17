import type { z } from "zod";

import type { RequestAuthenticatedEmployee } from "../auth/auth.types";
import {
  createOrderBodySchema,
  orderItemInputSchema,
  orderStatusSchema,
  orderTypeSchema,
  updateOrderBodySchema,
  updateOrderStatusBodySchema,
} from "./order.validation";

export type OrderType = z.infer<typeof orderTypeSchema>;
export type OrderStatus = z.infer<typeof orderStatusSchema>;
export type OrderItemInput = z.infer<typeof orderItemInputSchema>;
export type CreateOrderInput = z.infer<typeof createOrderBodySchema>;
export type UpdateOrderInput = z.infer<typeof updateOrderBodySchema>;
export type UpdateOrderStatusInput = z.infer<typeof updateOrderStatusBodySchema>;

export type OrderActor = RequestAuthenticatedEmployee;
