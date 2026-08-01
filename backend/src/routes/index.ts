import { Router } from "express";
import { prisma } from "../config/prisma";
import { asyncHandler } from "../shared/utils/asyncHandler";
import { AppError } from "../shared/errors/AppError";
import { ApiResponse } from "../shared/utils/ApiResponse";
import { validate } from "../middlewares/validate.middleware";
import { testSchema } from "../shared/validation/test.validation";

const router = Router();

// Existing health endpoint
router.get("/health",asyncHandler(async (_req, res) => {
    await prisma.$queryRaw`SELECT 1`;

    res.status(200).json(
      new ApiResponse(
        "Restaurant OS API is running 🚀",
        {
          database: "Connected",
          timestamp: new Date().toISOString(),
        }
      )
    );
  })
);

// TEMPORARY test
router.get(
  "/test-error",
  asyncHandler(async () => {
    throw new AppError("Async handler is working", 400);
  })
);

export default router;

/* 
Async Route
    ↓
throw AppError
    ↓
asyncHandler
    ↓
next(error)
    ↓
errorHandler
    ↓
400 JSON Response
*/