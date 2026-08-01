import type {
  ErrorRequestHandler
} from "express";

import { AppError } from "../shared/errors/AppError";
import { env } from "../config";
import { logger } from "../config/logger";

export const errorHandler: ErrorRequestHandler = (
  err,
  req,
  res,
  _next
) => {
  const statusCode =
    err instanceof AppError ? err.statusCode : 500;

  const message =
    statusCode === 500 && env.NODE_ENV === "production"
      ? "Internal server error"
      : err.message || "Internal server error";

  logger.error(
    {
      err,
      method: req.method,
      path: req.originalUrl,
    },
    message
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
  message,

  ...(err instanceof AppError &&
    err.details !== undefined && {
      errors: err.details,
    }),

  ...(env.NODE_ENV === "development" && {
    stack: err.stack,
  }),
});

};