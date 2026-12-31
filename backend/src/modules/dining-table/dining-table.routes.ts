import { Router } from "express";

import { requireAuth } from "../../middlewares/auth.middleware";
import { validate } from "../../middlewares/validate.middleware";

import {
  createDiningTable,
  deleteDiningTable,
  getDiningTableById,
  listDeletedDiningTables,
  listDiningTables,
  restoreDiningTable,
  updateDiningTable,
  updateDiningTableStatus,
} from "./dining-table.controller";
import {
  createDiningTableSchema,
  diningTableIdParamSchema,
  listDiningTablesSchema,
  restoreDiningTableSchema,
  updateDiningTableSchema,
  updateDiningTableStatusSchema,
} from "./dining-table.validation";

const router = Router();

router.use(requireAuth);

router.get("/", validate(listDiningTablesSchema), listDiningTables);
router.get("/deleted", validate(listDiningTablesSchema), listDeletedDiningTables);
router.get("/:id", validate(diningTableIdParamSchema), getDiningTableById);
router.post("/", validate(createDiningTableSchema), createDiningTable);
router.patch("/:id", validate(updateDiningTableSchema), updateDiningTable);
router.patch(
  "/:id/status",
  validate(updateDiningTableStatusSchema),
  updateDiningTableStatus
);
router.delete("/:id", validate(diningTableIdParamSchema), deleteDiningTable);
router.patch("/:id/restore", validate(restoreDiningTableSchema), restoreDiningTable);

export default router;
