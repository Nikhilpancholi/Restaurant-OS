import bcrypt from "bcrypt";
import crypto from "crypto";
import jwt from "jsonwebtoken";

import { env } from "../../config";
import { prisma } from "../../config/prisma";
import { AppError } from "../../shared/errors/AppError";
import { durationSecondsToMilliseconds } from "../../shared/utils/duration";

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

const getCookieBaseOptions = () => {
  const sameSite =
    env.AUTH_COOKIE_SAME_SITE ??
    (env.NODE_ENV === "production" ? "none" : "lax");

  return {
    httpOnly: true,
    secure: env.NODE_ENV === "production" || sameSite === "none",
    sameSite,
    path: AUTH_COOKIE_PATH,
  } as const;
};

const getJwtExpirationDate = (token: string): Date => {
  let decoded: jwt.JwtPayload | string;
  try {
    decoded = jwt.verify(token, env.JWT_REFRESH_SECRET);
  } catch {
    throw new AppError(AUTH_TOKEN_MISSING_MESSAGE, 500);
  }
  if (
    typeof decoded !== "object" ||
    decoded === null ||
    typeof decoded.exp !== "number" ||
    !Number.isFinite(decoded.exp)
  ) {
    throw new AppError(AUTH_TOKEN_MISSING_MESSAGE, 500);
  }

  const expiresAt = new Date(decoded.exp * 1000);
  if (Number.isNaN(expiresAt.getTime())) {
    throw new AppError(AUTH_TOKEN_MISSING_MESSAGE, 500);
  }
  return expiresAt;
};

const getCookieOptions = (refreshToken: string) => {
  if (!refreshToken) {
    throw new AppError(AUTH_TOKEN_MISSING_MESSAGE, 500);
  }

  const expiresAt = getJwtExpirationDate(refreshToken);
  const remainingLifetime = expiresAt.getTime() - Date.now();
  if (remainingLifetime <= 0) {
    throw new AppError(AUTH_TOKEN_MISSING_MESSAGE, 500);
  }
  const maxAge = Math.min(
    durationSecondsToMilliseconds(env.JWT_REFRESH_EXPIRES_SECONDS),
    remainingLifetime,
  );

  return {
    ...getCookieBaseOptions(),
    maxAge,
  };
};

const getClearCookieOptions = () => getCookieBaseOptions();

const hashToken = (token: string) =>
  crypto.createHash("sha256").update(token).digest("hex");

const signToken = (
  payload: AuthTokenPayload,
  secret: jwt.Secret,
  expiresIn: jwt.SignOptions["expiresIn"],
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
        env.JWT_ACCESS_EXPIRES_SECONDS,
    ),
    refreshToken: signToken(
      payload,
      env.JWT_REFRESH_SECRET,
        env.JWT_REFRESH_EXPIRES_SECONDS,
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
  } | null,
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

  if (
    typeof payload.employeeId !== "string" ||
    typeof payload.role !== "string"
  ) {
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
    const refreshTokenExpiresAt = getJwtExpirationDate(
      session.tokens.refreshToken,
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

    let payload: AuthTokenPayload;
    try {
      const decoded = jwt.verify(refreshToken, env.JWT_REFRESH_SECRET);
      payload = assertRefreshPayload(decoded);
    } catch (error) {
      if (
        error instanceof jwt.TokenExpiredError ||
        error instanceof jwt.JsonWebTokenError ||
        error instanceof jwt.NotBeforeError ||
        error instanceof AppError
      ) {
        throw new AppError(AUTH_TOKEN_MISSING_MESSAGE, 401);
      }
      throw error;
    }
    const refreshTokenHash = hashToken(refreshToken);

    return prisma.$transaction(async (transaction) => {
      const existingToken = ensureValidRefreshRecord(
        await authRepository.findRefreshTokenByHash(
          transaction,
          refreshTokenHash,
        ),
      );

      const employee = ensureActiveEmployee(
        await authRepository.findEmployeeById(transaction, payload.employeeId),
      );

      const session = issueSession(employee);
      const nextRefreshTokenHash = hashToken(session.tokens.refreshToken);
      const nextRefreshTokenExpiresAt = getJwtExpirationDate(
        session.tokens.refreshToken,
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
      refreshTokenHash,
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
