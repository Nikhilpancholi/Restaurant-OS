import { Router } from "express";

import { requireAuth } from "../../middlewares/auth.middleware";
import { validate } from "../../middlewares/validate.middleware";
import {
  getKitchenTicketById,
  listKitchenTickets,
  updateKitchenTicketItemStatus,
  updateKitchenTicketStatus,
} from "./kitchen.controller";
import {
  kitchenTicketIdSchema,
  listKitchenTicketsSchema,
  updateKitchenTicketItemStatusSchema,
  updateKitchenTicketStatusSchema,
} from "./kitchen.validation";

const router = Router();
router.use(requireAuth);
router.get("/tickets", validate(listKitchenTicketsSchema), listKitchenTickets);
router.get("/tickets/:id", validate(kitchenTicketIdSchema), getKitchenTicketById);
router.patch("/tickets/:id/status", validate(updateKitchenTicketStatusSchema), updateKitchenTicketStatus);
router.patch("/tickets/:id/items/:itemId/status", validate(updateKitchenTicketItemStatusSchema), updateKitchenTicketItemStatus);

export default router;
