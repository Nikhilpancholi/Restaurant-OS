import type {
  Request,
  Response,
  NextFunction,
} from "express";

import type { ZodType } from "zod";

import { AppError } from "../shared/errors/AppError";

export const validate =
  (schema: ZodType) =>
  (req: Request, _res: Response, next: NextFunction) => {
    const result = schema.safeParse({
      body: req.body,
      params: req.params,
      query: req.query,
    });

    if (!result.success) {
      const errors = result.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      }));

      return next(
        new AppError(
          "Validation failed",
          400,
          errors
        )
      );
    }

    next();
  };