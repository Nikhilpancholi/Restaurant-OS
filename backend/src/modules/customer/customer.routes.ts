import { Router } from "express";

import { requireAuth } from "../../middlewares/auth.middleware";
import { validate } from "../../middlewares/validate.middleware";

import {
  createCustomer,
  deleteCustomer,
  getCustomerById,
  listDeletedCustomers,
  listCustomers,
  restoreCustomer,
  updateCustomer,
} from "./customer.controller";
import {
  createCustomerSchema,
  customerIdParamSchema,
  deletedCustomersSchema,
  listCustomersSchema,
  restoreCustomerSchema,
  updateCustomerSchema,
} from "./customer.validation";

const router = Router();

router.use(requireAuth);

router.get("/", validate(listCustomersSchema), listCustomers);
router.get("/deleted", validate(deletedCustomersSchema), listDeletedCustomers);
router.get("/:id", validate(customerIdParamSchema), getCustomerById);
router.post("/", validate(createCustomerSchema), createCustomer);
router.patch("/:id", validate(updateCustomerSchema), updateCustomer);
router.delete("/:id", validate(customerIdParamSchema), deleteCustomer);
router.patch("/:id/restore", validate(restoreCustomerSchema), restoreCustomer);

export default router;
