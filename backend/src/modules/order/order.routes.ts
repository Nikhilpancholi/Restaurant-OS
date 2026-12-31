import { Router } from "express";

import { requireAuth } from "../../middlewares/auth.middleware";
import { validate } from "../../middlewares/validate.middleware";

import {
  createOrder,
  deleteOrder,
  getOrderById,
  listDeletedOrders,
  listOrders,
  restoreOrder,
  updateOrder,
  updateOrderStatus,
} from "./order.controller";
import {
  createOrderSchema,
  listDeletedOrdersSchema,
  listOrdersSchema,
  orderIdParamSchema,
  restoreOrderSchema,
  updateOrderSchema,
  updateOrderStatusSchema,
} from "./order.validation";

const router = Router();

router.use(requireAuth);

router.get("/", validate(listOrdersSchema), listOrders);
router.get("/deleted", validate(listDeletedOrdersSchema), listDeletedOrders);
router.get("/:id", validate(orderIdParamSchema), getOrderById);
router.post("/", validate(createOrderSchema), createOrder);
router.patch("/:id", validate(updateOrderSchema), updateOrder);
router.patch("/:id/status", validate(updateOrderStatusSchema), updateOrderStatus);
router.delete("/:id", validate(orderIdParamSchema), deleteOrder);
router.patch("/:id/restore", validate(restoreOrderSchema), restoreOrder);

export default router;
