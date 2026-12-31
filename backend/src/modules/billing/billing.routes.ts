import { Router } from "express";
import type { ErrorRequestHandler } from "express";
import { requireAuth } from "../../middlewares/auth.middleware";
import { validate } from "../../middlewares/validate.middleware";
import { AppError } from "../../shared/errors/AppError";
import { getSafeErrorMetadata, logger } from "../../config/logger";
import * as c from "./billing.controller";
import * as v from "./billing.validation";

const router = Router();
router.use(requireAuth);

router.get("/", validate(v.invoiceListSchema), c.listInvoices);
router.get("/discounts", validate(v.discountListSchema), c.listDiscounts);
router.get(
  "/order/:orderId",
  validate(v.invoiceByOrderIdSchema),
  c.getInvoiceByOrderId,
);
router.get("/:id", validate(v.invoiceIdSchema), c.getInvoice);
router.get("/:id/summary", validate(v.invoiceIdSchema), c.getInvoiceSummary);
router.get("/:id/payments", validate(v.invoiceIdSchema), c.getPaymentHistory);
router.post("/", validate(v.createInvoiceSchema), c.createInvoice);
router.patch("/:id", validate(v.updateInvoiceSchema), c.updateInvoice);
router.post("/:id/payments", validate(v.recordPaymentSchema), c.recordPayment);
router.post("/:id/void", validate(v.voidInvoiceSchema), c.voidInvoice);
router.post("/:id/reissue", validate(v.reissueInvoiceSchema), c.reissueInvoice);

const billingErrorHandler: ErrorRequestHandler = (error, req, res, _next) => {
  if (error instanceof AppError) {
    res.status(error.statusCode).json({
      success: false,
      message: error.message,
      ...(error.details !== undefined ? { errors: error.details } : {}),
    });
    return;
  }

  logger.error(
    {
      error: getSafeErrorMetadata(error),
      method: req.method,
      path: req.path,
    },
    "Billing request failed",
  );
  res.status(500).json({ success: false, message: "Internal server error" });
};

router.use(billingErrorHandler);

export default router;
