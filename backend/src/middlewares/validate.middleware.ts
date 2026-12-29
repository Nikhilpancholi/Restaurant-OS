import type {
  Request,
  Response,
  NextFunction,
} from "express";

import type { ZodType } from "zod";

import { AppError } from "../shared/errors/AppError";

export type ValidatedRequestData = Record<string, unknown>;

declare global {
  namespace Express {
    interface Locals {
      validated?: ValidatedRequestData;
    }
  }
}

const isObjectRecord = (value: unknown): value is ValidatedRequestData =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const mergeValidatedData = (
  existing: ValidatedRequestData,
  incoming: ValidatedRequestData,
): ValidatedRequestData => {
  const merged = { ...existing };

  for (const [key, incomingValue] of Object.entries(incoming)) {
    const existingValue = merged[key];

    merged[key] =
      isObjectRecord(existingValue) && isObjectRecord(incomingValue)
        ? { ...existingValue, ...incomingValue }
        : incomingValue;
  }

  return merged;
};

export const getValidatedData = <TOutput>(
  res: Response,
  requiredSections: readonly string[] = [],
): TOutput => {
  const validated = res.locals.validated;

  if (!isObjectRecord(validated)) {
    throw new AppError(
      "Validated request data is missing",
      500,
      undefined,
      false,
    );
  }

  const missingSections = requiredSections.filter(
    (section) => !(section in validated),
  );
  if (missingSections.length > 0) {
    throw new AppError(
      `Validated request data is missing required section: ${missingSections.join(", ")}`,
      500,
      undefined,
      false,
    );
  }

  return validated as TOutput;
};

export const validate =
  (schema: ZodType) =>
  (req: Request, res: Response, next: NextFunction) => {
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

    if (!isObjectRecord(result.data)) {
      return next(
        new AppError(
          "Validated request data must be an object",
          500,
          undefined,
          false,
        ),
      );
    }

    const existing = isObjectRecord(res.locals.validated)
      ? res.locals.validated
      : {};

    res.locals.validated = mergeValidatedData(existing, result.data);
    next();
  };