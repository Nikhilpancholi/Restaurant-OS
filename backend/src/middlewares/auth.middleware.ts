import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";

import { env } from "../config";
import { prisma } from "../config/prisma";
import { AppError } from "../shared/errors/AppError";

import { AUTH_FAILURE_MESSAGE } from "../modules/auth/auth.constants";
import { authRepository } from "../modules/auth/auth.repository";
import type {
  AuthTokenPayload,
  RequestAuthenticatedEmployee,
} from "../modules/auth/auth.types";

declare module "express-serve-static-core" {
  interface Request {
    authenticatedEmployee?: RequestAuthenticatedEmployee;
  }
}

const assertAccessPayload = (value: unknown): AuthTokenPayload => {
  if (
    typeof value !== "object" ||
    value === null ||
    !("employeeId" in value) ||
    !("role" in value)
  ) {
    throw new AppError(AUTH_FAILURE_MESSAGE, 401);
  }

  const payload = value as Record<string, unknown>;

  if (typeof payload.employeeId !== "string" || typeof payload.role !== "string") {
    throw new AppError(AUTH_FAILURE_MESSAGE, 401);
  }

  return {
    employeeId: payload.employeeId,
    role: payload.role,
  };
};

const getAccessTokenFromRequest = (req: Request): string | null => {
  const authorizationHeader = req.header("authorization");

  if (authorizationHeader?.startsWith("Bearer ")) {
    return authorizationHeader.slice("Bearer ".length).trim();
  }

  return null;
};

const toSafeEmployee = (
  employee: NonNullable<Awaited<ReturnType<typeof authRepository.findEmployeeById>>>
): RequestAuthenticatedEmployee => ({
  id: employee.id,
  name: employee.name,
  email: employee.email,
  phone: employee.phone,
  isActive: employee.isActive,
  role: {
    id: employee.role.id,
    name: employee.role.name,
    description: employee.role.description ?? null,
  },
});

export const requireAuth = async (
  req: Request,
  _res: Response,
  next: NextFunction
) => {
  const token = getAccessTokenFromRequest(req);

  if (!token) {
    return next(new AppError(AUTH_FAILURE_MESSAGE, 401));
  }

  try {
    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET);
    const payload = assertAccessPayload(decoded);

    const employee = await authRepository.findEmployeeById(
      prisma,
      payload.employeeId
    );

    if (!employee || !employee.isActive) {
      throw new AppError(AUTH_FAILURE_MESSAGE, 401);
    }

    req.authenticatedEmployee = toSafeEmployee(employee);

    return next();
  } catch {
    return next(new AppError(AUTH_FAILURE_MESSAGE, 401));
  }
};
