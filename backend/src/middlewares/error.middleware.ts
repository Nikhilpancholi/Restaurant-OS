import type { ErrorRequestHandler } from "express";

import { AppError } from "../shared/errors/AppError";
import { env } from "../config";
import { getSafeErrorMetadata, logger } from "../config/logger";
import {
  classifyPrismaErrorAsAppError,
} from "../shared/errors/prisma-errors";

export const errorHandler: ErrorRequestHandler = (err, req, res, next) => {
  if (res.headersSent) {
    logger.error(
      {
        error: getSafeErrorMetadata(err),
        method: req.method,
        path: req.path,
        statusCode: res.statusCode,
      },
      "Request failed after headers were sent",
    );
    return next(err);
  }

  let classifiedError: AppError | null = null;
  if (err instanceof AppError) {
    classifiedError = err;
  } else if (
    err &&
    typeof err === "object" &&
    "status" in err &&
    typeof err.status === "number" &&
    (err.status === 400 || err.status === 413)
  ) {
    classifiedError =
      err.status === 413
        ? new AppError("Payload too large", 413)
        : new AppError("Invalid JSON request body", 400);
  } else if (
    err &&
    typeof err === "object" &&
    "type" in err &&
    err.type === "entity.parse.failed"
  ) {
    classifiedError = new AppError("Invalid JSON request body", 400);
  } else {
    classifiedError = classifyPrismaErrorAsAppError(err);
  }

  const statusCode = classifiedError?.statusCode ?? 500;

  const message =
    statusCode === 500 && env.NODE_ENV === "production"
      ? "Internal server error"
      : classifiedError?.message ?? err?.message ?? "Internal server error";
  const safeMessage =
    statusCode === 500 && env.NODE_ENV === "production"
      ? "Internal server error"
      : statusCode === 503
        ? "Database temporarily unavailable"
        : message;

  logger.error(
    {
      error: getSafeErrorMetadata(err),
      method: req.method,
      path: req.path,
      statusCode,
    },
    "Request failed",
  );

  //   res.status(statusCode).json({
  //     success: false,
  //     message,

  //     ...(env.NODE_ENV === "development" && {
  //       stack: err.stack,
  //     }),
  //   });

  res.status(statusCode).json({
    success: false,
    message: safeMessage,

    ...(classifiedError instanceof AppError &&
      classifiedError.details !== undefined && {
        errors: classifiedError.details,
      }),

    ...(env.NODE_ENV === "development" && {
      stack: err.stack,
    }),
  });
};
