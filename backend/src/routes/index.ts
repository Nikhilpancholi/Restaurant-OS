import { Router } from "express";

import { prisma } from "../config/prisma";
import { asyncHandler } from "../shared/utils/asyncHandler";
import { AppError } from "../shared/errors/AppError";
import { ApiResponse } from "../shared/utils/ApiResponse";

import authRoutes from "../modules/auth/auth.routes";
import customerRoutes from "../modules/customer/customer.routes";
import diningTableRoutes from "../modules/dining-table/dining-table.routes";
import employeeRoutes from "../modules/employee/employee.routes";
import menuRoutes from "../modules/menu/menu.routes";
import orderRoutes from "../modules/order/order.routes";
import kitchenRoutes from "../modules/kitchen/kitchen.routes";
import inventoryRoutes from "../modules/inventory/inventory.routes";
import billingRoutes from "../modules/billing/billing.routes";

const router = Router();

router.get(
  "/health",
  asyncHandler(async (_req, res) => {
    await prisma.$queryRaw`SELECT 1`;

    res.status(200).json(
      new ApiResponse("Restaurant OS API is running 🚀", {
        database: "Connected",
        timestamp: new Date().toISOString(),
      })
    );
  })
);

router.use("/auth", authRoutes);
router.use("/customers", customerRoutes);
router.use("/dining-tables", diningTableRoutes);
router.use("/employees", employeeRoutes);
router.use("/menu", menuRoutes);
router.use("/orders", orderRoutes);
router.use("/kitchen", kitchenRoutes);
router.use("/inventory", inventoryRoutes);
router.use("/billing", billingRoutes);

router.get(
  "/test-error",
  asyncHandler(async () => {
    throw new AppError("Async handler is working", 400);
  })
);

export default router;
