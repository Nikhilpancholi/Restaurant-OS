import bcrypt from "bcrypt";
import crypto from "crypto";
import jwt from "jsonwebtoken";

import { env } from "../../config";
import { prisma } from "../../config/prisma";
import { AppError } from "../../shared/errors/AppError";

import {
  AUTH_FAILURE_MESSAGE,
  AUTH_TOKEN_MISSING_MESSAGE,
  AUTH_COOKIE_PATH,
} from "./auth.constants";
import { authRepository } from "./auth.repository";
import type {
  AuthSession,
  AuthTokenPayload,
  EmployeeWithRole,
  SafeEmployee,
  SessionTokens,
} from "./auth.types";

const toSafeEmployee = (employee: EmployeeWithRole): SafeEmployee => ({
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

const parseDurationToMs = (duration: string): number | null => {
  const trimmed = duration.trim();

  if (/^\d+$/.test(trimmed)) {
    return Number(trimmed) * 1000;
  }

  const match = trimmed.match(/^(\d+)(ms|s|m|h|d|w)$/i);

  if (!match) {
    return null;
  }

  const value = Number(match[1]);
  const unit = match[2].toLowerCase();

  const multipliers: Record<string, number> = {
    ms: 1,
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
    w: 7 * 24 * 60 * 60 * 1000,
  };

  return value * multipliers[unit];
};

const getRefreshTokenMaxAge = () =>
  parseDurationToMs(env.JWT_REFRESH_EXPIRES_IN) ?? undefined;

const getCookieOptions = () => ({
  httpOnly: true,
  secure: env.NODE_ENV === "production",
  sameSite: (env.AUTH_COOKIE_SAME_SITE ?? (env.NODE_ENV === "production" ? "none" : "lax")) as "lax" | "strict" | "none",
  path: AUTH_COOKIE_PATH,
  maxAge: getRefreshTokenMaxAge(),
});

const getClearCookieOptions = () => ({
  httpOnly: true,
  secure: env.NODE_ENV === "production",
  sameSite: (env.AUTH_COOKIE_SAME_SITE ?? (env.NODE_ENV === "production" ? "none" : "lax")) as "lax" | "strict" | "none",
  path: AUTH_COOKIE_PATH,
});

const hashToken = (token: string) =>
  crypto.createHash("sha256").update(token).digest("hex");

const signToken = (
  payload: AuthTokenPayload,
  secret: jwt.Secret,
  expiresIn: jwt.SignOptions["expiresIn"]
) =>
  jwt.sign(payload, secret, {
    expiresIn,
  });

const buildSessionTokens = (employee: EmployeeWithRole): SessionTokens => {
  const payload: AuthTokenPayload = {
    employeeId: employee.id,
    role: employee.role.name,
  };

  return {
    accessToken: signToken(
      payload,
      env.JWT_ACCESS_SECRET,
      env.JWT_ACCESS_EXPIRES_IN as jwt.SignOptions["expiresIn"]
    ),
    refreshToken: signToken(
      payload,
      env.JWT_REFRESH_SECRET,
      env.JWT_REFRESH_EXPIRES_IN as jwt.SignOptions["expiresIn"]
    ),
  };
};

const ensureActiveEmployee = (employee: EmployeeWithRole | null) => {
  if (!employee || !employee.isActive) {
    throw new AppError(AUTH_FAILURE_MESSAGE, 401);
  }

  return employee;
};

const ensureValidRefreshRecord = (
  refreshToken: {
    id: string;
    expiresAt: Date;
    revokedAt: Date | null;
  } | null
) => {
  if (!refreshToken) {
    throw new AppError(AUTH_TOKEN_MISSING_MESSAGE, 401);
  }

  if (refreshToken.revokedAt) {
    throw new AppError(AUTH_TOKEN_MISSING_MESSAGE, 401);
  }

  if (refreshToken.expiresAt.getTime() <= Date.now()) {
    throw new AppError(AUTH_TOKEN_MISSING_MESSAGE, 401);
  }

  return refreshToken;
};

const assertRefreshPayload = (value: unknown): AuthTokenPayload => {
  if (
    typeof value !== "object" ||
    value === null ||
    !("employeeId" in value) ||
    !("role" in value)
  ) {
    throw new AppError(AUTH_TOKEN_MISSING_MESSAGE, 401);
  }

  const payload = value as Record<string, unknown>;

  if (typeof payload.employeeId !== "string" || typeof payload.role !== "string") {
    throw new AppError(AUTH_TOKEN_MISSING_MESSAGE, 401);
  }

  return {
    employeeId: payload.employeeId,
    role: payload.role,
  };
};

const issueSession = (employee: EmployeeWithRole): AuthSession => {
  const tokens = buildSessionTokens(employee);

  return {
    employee: toSafeEmployee(employee),
    tokens,
  };
};

export const authService = {
  getCookieOptions,
  getClearCookieOptions,

  async login(email: string, password: string): Promise<AuthSession> {
    const employee = await authRepository.findEmployeeByEmail(prisma, email);

    if (!employee || !employee.isActive) {
      throw new AppError(AUTH_FAILURE_MESSAGE, 401);
    }

    const passwordMatches = await bcrypt.compare(password, employee.password);

    if (!passwordMatches) {
      throw new AppError(AUTH_FAILURE_MESSAGE, 401);
    }

    const session = issueSession(employee);
    const refreshTokenHash = hashToken(session.tokens.refreshToken);
    const refreshTokenExpiresAt = new Date(
      Date.now() + (getRefreshTokenMaxAge() ?? 0)
    );

    await authRepository.createRefreshToken(prisma, {
      employeeId: employee.id,
      tokenHash: refreshTokenHash,
      expiresAt: refreshTokenExpiresAt,
    });

    return session;
  },

  async refresh(refreshToken: string): Promise<AuthSession> {
    if (!refreshToken) {
      throw new AppError(AUTH_TOKEN_MISSING_MESSAGE, 401);
    }

    const decoded = jwt.verify(refreshToken, env.JWT_REFRESH_SECRET);
    const payload = assertRefreshPayload(decoded);
    const refreshTokenHash = hashToken(refreshToken);

    return prisma.$transaction(async (transaction) => {
      const existingToken = ensureValidRefreshRecord(
        await authRepository.findRefreshTokenByHash(transaction, refreshTokenHash)
      );

      const employee = ensureActiveEmployee(
        await authRepository.findEmployeeById(transaction, payload.employeeId)
      );

      const session = issueSession(employee);
      const nextRefreshTokenHash = hashToken(session.tokens.refreshToken);
      const nextRefreshTokenExpiresAt = new Date(
        Date.now() + (getRefreshTokenMaxAge() ?? 0)
      );

      await authRepository.createRefreshToken(transaction, {
        employeeId: employee.id,
        tokenHash: nextRefreshTokenHash,
        expiresAt: nextRefreshTokenExpiresAt,
      });

      await authRepository.revokeRefreshToken(transaction, existingToken.id);

      return session;
    });
  },

  async logout(refreshToken: string) {
    if (!refreshToken) {
      return {
        loggedOut: true,
      };
    }

    const refreshTokenHash = hashToken(refreshToken);
    const existingToken = await authRepository.findRefreshTokenByHash(
      prisma,
      refreshTokenHash
    );

    if (existingToken && !existingToken.revokedAt) {
      await authRepository.revokeRefreshToken(prisma, existingToken.id);
    }

    return {
      loggedOut: true,
    };
  },

  async me(employeeId: string) {
    const employee = await authRepository.findEmployeeById(prisma, employeeId);

    if (!employee || !employee.isActive) {
      throw new AppError(AUTH_FAILURE_MESSAGE, 401);
    }

    return toSafeEmployee(employee);
  },
};
