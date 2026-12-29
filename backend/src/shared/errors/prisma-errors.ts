import { Prisma } from "../../generated/prisma/client";
import { AppError } from "./AppError";

export type PrismaErrorClassification =
  | "unique"
  | "connectivity"
  | "known-request"
  | "unknown";

export const getPrismaErrorCode = (error: unknown): string | undefined => {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    return error.code;
  }
  if (error instanceof Prisma.PrismaClientInitializationError) {
    return error.errorCode;
  }
  return undefined;
};

export const classifyPrismaError = (
  error: unknown,
): PrismaErrorClassification => {
  const code = getPrismaErrorCode(error);

  if (code === "P2002") {
    return "unique";
  }
  if (
    code === "P1001" ||
    code === "P1017" ||
    code === "45028" ||
    code === "45060"
  ) {
    return "connectivity";
  }
  if (
    error instanceof Prisma.PrismaClientKnownRequestError ||
    error instanceof Prisma.PrismaClientInitializationError ||
    error instanceof Prisma.PrismaClientUnknownRequestError
  ) {
    return "known-request";
  }
  return "unknown";
};

export const classifyPrismaErrorAsAppError = (
  error: unknown,
): AppError | null => {
  const classification = classifyPrismaError(error);

  if (classification === "unique") {
    return new AppError("A record with these unique values already exists", 409);
  }
  if (classification === "connectivity") {
    return new AppError("Database temporarily unavailable", 503);
  }
  return null;
};
