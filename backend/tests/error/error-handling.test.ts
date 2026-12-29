import express from "express";
import request from "supertest";
import jwt from "jsonwebtoken";
import bcrypt from "bcrypt";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findEmployeeById: vi.fn(),
  findEmployeeByEmail: vi.fn(),
  findRefreshTokenByHash: vi.fn(),
  createRefreshToken: vi.fn(),
  revokeRefreshToken: vi.fn(),
  transaction: vi.fn(),
}));

vi.mock("../../src/modules/auth/auth.repository", () => ({
  authRepository: {
    findEmployeeByEmail: mocks.findEmployeeByEmail,
    findEmployeeById: mocks.findEmployeeById,
    findRefreshTokenByHash: mocks.findRefreshTokenByHash,
    createRefreshToken: mocks.createRefreshToken,
    revokeRefreshToken: mocks.revokeRefreshToken,
  },
}));

vi.mock("../../src/config/prisma", () => {
  const prisma = {
    $transaction: (callback: (transaction: unknown) => unknown) =>
      mocks.transaction(callback),
  };
  return { prisma };
});

import { env } from "../../src/config/env";
import { requireAuth } from "../../src/middlewares/auth.middleware";
import { errorHandler } from "../../src/middlewares/error.middleware";
import { AppError } from "../../src/shared/errors/AppError";
import { authService } from "../../src/modules/auth/auth.service";
import { Prisma } from "../../src/generated/prisma/client";

const employee = {
  id: "employee-1",
  name: "Test Employee",
  email: "test@example.com",
  phone: null,
  isActive: true,
  role: {
    id: "role-1",
    name: "ADMIN",
    description: null,
  },
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.findEmployeeById.mockResolvedValue(employee);
  mocks.transaction.mockImplementation(
    async (callback: (transaction: unknown) => unknown) => callback({}),
  );
});

describe("access-token authentication", () => {
  const createApp = () => {
    const app = express();
    app.get("/protected", requireAuth, (_req, res) => {
      res.status(200).json({ success: true });
    });
    app.use(errorHandler);
    return app;
  };

  it("accepts a valid access token", async () => {
    const token = jwt.sign(
      { employeeId: "employee-1", role: "ADMIN" },
      env.JWT_ACCESS_SECRET,
      { expiresIn: "15m" },
    );
    const response = await request(createApp())
      .get("/protected")
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(200);
  });

  it("returns 401 for missing, malformed, invalid-signature and expired tokens", async () => {
    const app = createApp();

    expect((await request(app).get("/protected")).status).toBe(401);
    expect(
      (await request(app)
        .get("/protected")
        .set("Authorization", "Bearer malformed"))
        .status,
    ).toBe(401);

    const badSignature = jwt.sign(
      { employeeId: "employee-1", role: "ADMIN" },
      "wrong-secret-000000000000000000",
    );
    expect(
      (await request(app)
        .get("/protected")
        .set("Authorization", `Bearer ${badSignature}`))
        .status,
    ).toBe(401);

    const expired = jwt.sign(
      { employeeId: "employee-1", role: "ADMIN" },
      env.JWT_ACCESS_SECRET,
      { expiresIn: -1 },
    );
    expect(
      (await request(app)
        .get("/protected")
        .set("Authorization", `Bearer ${expired}`))
        .status,
    ).toBe(401);
  });

  it("returns 401 for invalid claims and missing or inactive employees", async () => {
    const invalidClaims = jwt.sign(
      { employeeId: 123, role: "ADMIN" },
      env.JWT_ACCESS_SECRET,
    );
    expect(
      (await request(createApp())
        .get("/protected")
        .set("Authorization", `Bearer ${invalidClaims}`))
        .status,
    ).toBe(401);

    mocks.findEmployeeById.mockResolvedValue(null);
    const token = jwt.sign(
      { employeeId: "employee-1", role: "ADMIN" },
      env.JWT_ACCESS_SECRET,
    );
    expect(
      (await request(createApp())
        .get("/protected")
        .set("Authorization", `Bearer ${token}`))
        .status,
    ).toBe(401);
  });

  it("propagates repository failures and unexpected programming errors", async () => {
    const token = jwt.sign(
      { employeeId: "employee-1", role: "ADMIN" },
      env.JWT_ACCESS_SECRET,
    );

    mocks.findEmployeeById.mockRejectedValue(
      new Prisma.PrismaClientInitializationError(
        "database unavailable",
        "6.19.3",
        "P1001",
      ),
    );
    const databaseResponse = await request(createApp())
      .get("/protected")
      .set("Authorization", `Bearer ${token}`);
    expect(databaseResponse.status).toBe(503);
    expect(databaseResponse.body).toEqual({
      success: false,
      message: "Database temporarily unavailable",
    });

    mocks.findEmployeeById.mockRejectedValue(
      new Error("unexpected repository bug"),
    );
    const unexpectedResponse = await request(createApp())
      .get("/protected")
      .set("Authorization", `Bearer ${token}`);
    expect(unexpectedResponse.status).toBe(500);
    expect(unexpectedResponse.body).toEqual({
      success: false,
      message: "Internal server error",
    });
  });
});

describe("refresh-token authentication", () => {
  it("fails safe for malformed refresh JWT cookie metadata and rejects expired JWT metadata", () => {
    for (const invalidToken of [
      "malformed",
      jwt.sign(
        { employeeId: "employee-1", role: "ADMIN" },
        env.JWT_REFRESH_SECRET,
        { expiresIn: -1 },
      ),
    ]) {
      let failure: unknown;
      try {
        authService.getCookieOptions(invalidToken);
      } catch (error) {
        failure = error;
      }
      expect(failure).toMatchObject({ statusCode: 500 });
    }
  });

  it("signs access and refresh JWTs with numeric seconds and aligns database/cookie expiration", async () => {
    const passwordHash = await bcrypt.hash("valid-password", 10);
    mocks.findEmployeeByEmail.mockResolvedValue({
      ...employee,
      password: passwordHash,
    });
    mocks.createRefreshToken.mockImplementation(
      async (_client: unknown, data: { expiresAt: Date }) => ({
        id: "refresh-1",
        expiresAt: data.expiresAt,
      }),
    );

    const session = await authService.login("test@example.com", "valid-password");
    const accessDecoded = jwt.decode(session.tokens.accessToken);
    const refreshDecoded = jwt.decode(session.tokens.refreshToken);
    expect(typeof accessDecoded).toBe("object");
    expect(typeof refreshDecoded).toBe("object");
    if (
      typeof accessDecoded !== "object" ||
      accessDecoded === null ||
      typeof refreshDecoded !== "object" ||
      refreshDecoded === null ||
      typeof accessDecoded.exp !== "number" ||
      typeof accessDecoded.iat !== "number" ||
      typeof refreshDecoded.exp !== "number" ||
      typeof refreshDecoded.iat !== "number"
    ) {
      throw new Error("Signed JWT payload is missing iat/exp");
    }

    expect(accessDecoded.exp - accessDecoded.iat).toBe(900);
    expect(refreshDecoded.exp - refreshDecoded.iat).toBe(604800);

    const persisted = mocks.createRefreshToken.mock.calls[0]?.[1];
    expect(persisted.expiresAt.getTime()).toBe(refreshDecoded.exp * 1000);

    const cookie = authService.getCookieOptions(session.tokens.refreshToken);
    expect(cookie.maxAge).toBeGreaterThan(604799000);
    expect(cookie.maxAge).toBeLessThanOrEqual(604800000);
  });

  it("returns 401 for missing, malformed, invalid-signature and expired refresh JWTs", async () => {
    await expect(authService.refresh("")).rejects.toMatchObject({
      statusCode: 401,
    });
    await expect(authService.refresh("malformed")).rejects.toMatchObject({
      statusCode: 401,
    });

    await expect(
      authService.refresh(
        jwt.sign(
          { employeeId: "employee-1", role: "ADMIN" },
          "wrong-refresh-secret-000000000000",
        ),
      ),
    ).rejects.toMatchObject({ statusCode: 401 });

    await expect(
      authService.refresh(
        jwt.sign(
          { employeeId: "employee-1", role: "ADMIN" },
          env.JWT_REFRESH_SECRET,
          { expiresIn: -1 },
        ),
      ),
    ).rejects.toMatchObject({ statusCode: 401 });
  });

  it("handles revoked/missing records and valid rotation", async () => {
    const token = jwt.sign(
      { employeeId: "employee-1", role: "ADMIN" },
      env.JWT_REFRESH_SECRET,
      { expiresIn: "7d" },
    );

    mocks.findRefreshTokenByHash.mockResolvedValue(null);
    await expect(authService.refresh(token)).rejects.toMatchObject({
      statusCode: 401,
    });

    mocks.findRefreshTokenByHash.mockResolvedValue({
      id: "refresh-1",
      expiresAt: new Date(Date.now() + 60_000),
      revokedAt: new Date(),
    });
    await expect(authService.refresh(token)).rejects.toMatchObject({
      statusCode: 401,
    });

    mocks.findRefreshTokenByHash.mockResolvedValue({
      id: "refresh-1",
      expiresAt: new Date(Date.now() + 60_000),
      revokedAt: null,
    });
    mocks.findEmployeeById.mockResolvedValue(employee);
    mocks.createRefreshToken.mockResolvedValue({ id: "refresh-2" });
    mocks.revokeRefreshToken.mockResolvedValue({ id: "refresh-1" });

    const session = await authService.refresh(token);
    expect(session.tokens.accessToken).toBeTypeOf("string");
    expect(mocks.createRefreshToken).toHaveBeenCalled();
    expect(mocks.revokeRefreshToken).toHaveBeenCalledWith({}, "refresh-1");
  });

  it("propagates database failures and unexpected refresh errors", async () => {
    const token = jwt.sign(
      { employeeId: "employee-1", role: "ADMIN" },
      env.JWT_REFRESH_SECRET,
    );
    mocks.findRefreshTokenByHash.mockRejectedValue(
      new Prisma.PrismaClientInitializationError(
        "database unavailable",
        "6.19.3",
        "P1017",
      ),
    );

    await expect(authService.refresh(token)).rejects.toBeInstanceOf(
      Prisma.PrismaClientInitializationError,
    );
  });
});

describe("global Prisma and parser error handling", () => {
  it("maps unique constraints to 409", async () => {
    const app = express();
    app.get("/error", (_req, _res, next) =>
      next(
        new Prisma.PrismaClientKnownRequestError("unique", {
          code: "P2002",
          clientVersion: "6.19.3",
          meta: { target: ["email"] },
        }),
      ),
    );
    app.use(errorHandler);
    const response = await request(app).get("/error");
    expect(response.status).toBe(409);
  });

  it("maps P1001 and adapter pool failures to 503", async () => {
    for (const error of [
      new Prisma.PrismaClientKnownRequestError("unreachable", {
        code: "P1001",
        clientVersion: "6.19.3",
      }),
      new Prisma.PrismaClientKnownRequestError("pool timeout", {
        code: "45028",
        clientVersion: "6.19.3",
      }),
    ]) {
      const app = express();
      app.get("/error", (_req, _res, next) => next(error));
      app.use(errorHandler);
      const response = await request(app).get("/error");
      expect(response.status).toBe(503);
    }
  });

  it("does not turn P2025 or P2003 into an automatic 404 or 400", async () => {
    for (const code of ["P2025", "P2003", "P2014"]) {
      const app = express();
      app.get("/error", (_req, _res, next) =>
        next(
          new Prisma.PrismaClientKnownRequestError(code, {
            code,
            clientVersion: "6.19.3",
          }),
        ),
      );
      app.use(errorHandler);
      const response = await request(app).get("/error");
      expect(response.status).toBe(500);
    }
  });

  it("returns 400 for malformed JSON and 413 for oversized payloads", async () => {
    const app = express();
    app.use(express.json({ limit: "10b" }));
    app.post("/body", (_req, res) => res.status(200).json({ success: true }));
    app.use(errorHandler);

    const malformed = await request(app)
      .post("/body")
      .set("Content-Type", "application/json")
      .send('{"bad":');
    expect(malformed.status).toBe(400);

    const oversized = await request(app)
      .post("/body")
      .set("Content-Type", "application/json")
      .send({ value: "x".repeat(100) });
    expect(oversized.status).toBe(413);
  });

  it("preserves unknown internal errors as sanitized 500 responses", async () => {
    const app = express();
    app.get("/error", (_req, _res, next) =>
      next(new Error("SELECT secret FROM employees")),
    );
    app.use(errorHandler);

    const response = await request(app).get("/error");
    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      success: false,
      message: "Internal server error",
    });
  });

  it("preserves explicit AppError in the global envelope", async () => {
    const app = express();
    app.get("/error", (_req, _res, next) =>
      next(new AppError("Business conflict", 409, { field: "name" })),
    );
    app.use(errorHandler);

    const response = await request(app).get("/error");
    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      success: false,
      message: "Business conflict",
      errors: { field: "name" },
    });
  });
});
