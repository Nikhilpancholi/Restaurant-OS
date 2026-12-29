import compression from "compression";
import express from "express";
import { gzipSync } from "node:zlib";
import { Writable } from "node:stream";
import { BlockList } from "node:net";
import pino from "pino";
import request from "supertest";
import jwt from "jsonwebtoken";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import {
  parseSeedAdminConfig,
  SeedConfigurationError,
} from "../../src/config/seed-admin";
import { createRateLimitKeyGenerator } from "../../src/middlewares/auth-rate-limit.middleware";
import type { AuthSession } from "../../src/modules/auth/auth.types";
import { loggerOptions, getSafeErrorMetadata } from "../../src/config/logger";

vi.mock("dotenv", () => ({
  default: { config: () => ({}) },
}));

const prismaMocks = vi.hoisted(() => ({
  queryRaw: vi.fn(),
}));

vi.mock("../../src/config/prisma", () => ({
  prisma: {
    $queryRaw: prismaMocks.queryRaw,
  },
}));

const allowedOrigin = "https://frontend.example";
const loginPayload = {
  email: "employee@example.test",
  password: "test-password",
};
const testAccessToken = jwt.sign(
  { employeeId: "employee-test-id", role: "ADMIN" },
  "security-test-access-secret-0000000000",
  { expiresIn: "15m" },
);
const testRefreshToken = jwt.sign(
  { employeeId: "employee-test-id", role: "ADMIN" },
  "security-test-refresh-secret-0000000000",
  { expiresIn: "7d" },
);
const session: AuthSession = {
  employee: {
    id: "employee-test-id",
    name: "Test Employee",
    email: loginPayload.email,
    phone: null,
    isActive: true,
    role: {
      id: "role-test-id",
      name: "ADMIN",
      description: null,
    },
  },
  tokens: {
    accessToken: testAccessToken,
    refreshToken: testRefreshToken,
  },
};

let app: (typeof import("../../src/app"))["default"];
let authService: (typeof import("../../src/modules/auth/auth.service"))["authService"];

beforeAll(async () => {
  app = (await import("../../src/app")).default;
  authService = (await import("../../src/modules/auth/auth.service"))
    .authService;
});

beforeEach(() => {
  vi.restoreAllMocks();
  prismaMocks.queryRaw.mockReset().mockResolvedValue([{ result: 1 }]);
});

describe("public routes and origin protection", () => {
  it("keeps health available and does not expose database details", async () => {
    const response = await request(app).get("/api/v1/health");

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      success: true,
      data: { database: "Connected" },
    });
    expect(response.body.data.timestamp).toEqual(expect.any(String));
    expect(JSON.stringify(response.body)).not.toContain("DATABASE_URL");
  });

  it("returns a generic production error when the health database check fails", async () => {
    prismaMocks.queryRaw.mockRejectedValueOnce(
      Object.assign(new Error("database-password-marker"), { code: "P1001" }),
    );

    const response = await request(app).get("/api/v1/health");

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      success: false,
      message: "Internal server error",
    });
    expect(JSON.stringify(response.body)).not.toContain(
      "database-password-marker",
    );
    expect(response.body.stack).toBeUndefined();
  });

  it("does not expose the debug error endpoint", async () => {
    const response = await request(app).get("/api/v1/test-error");

    expect(response.status).toBe(404);
    expect(response.body.stack).toBeUndefined();
  });

  it("allows credentialed preflight only for an exact configured origin", async () => {
    const allowed = await request(app)
      .options("/api/v1/auth/refresh")
      .set("Origin", allowedOrigin)
      .set("Access-Control-Request-Method", "POST");

    expect(allowed.status).toBe(204);
    expect(allowed.headers["access-control-allow-origin"]).toBe(allowedOrigin);
    expect(allowed.headers["access-control-allow-credentials"]).toBe("true");

    const denied = await request(app)
      .options("/api/v1/auth/refresh")
      .set("Origin", "https://untrusted.example")
      .set("Access-Control-Request-Method", "POST");

    expect(denied.status).toBe(403);
  });

  it("rejects untrusted and null origins even when Referer is trusted", async () => {
    for (const origin of ["https://untrusted.example", "null"]) {
      const response = await request(app)
        .post("/api/v1/auth/login")
        .set("Origin", origin)
        .set("Referer", `${allowedOrigin}/login`)
        .send(loginPayload);

      expect(response.status).toBe(403);
    }
  });

  it("uses Referer when Origin is missing and rejects an untrusted Referer", async () => {
    const trusted = await request(app)
      .post("/api/v1/auth/logout")
      .set("Referer", `${allowedOrigin}/account`)
      .send({});
    expect(trusted.status).toBe(200);

    const untrusted = await request(app)
      .post("/api/v1/auth/logout")
      .set("Referer", "https://untrusted.example/account")
      .send({});
    expect(untrusted.status).toBe(403);
  });

  it("allows headerless JSON clients but rejects headerless form submissions", async () => {
    vi.spyOn(authService, "login").mockResolvedValue(session);

    const jsonRequest = await request(app)
      .post("/api/v1/auth/login")
      .send(loginPayload);
    expect(jsonRequest.status).toBe(200);

    const formRequest = await request(app)
      .post("/api/v1/auth/login")
      .type("form")
      .send(loginPayload);
    expect(formRequest.status).toBe(403);
  });

  it("protects refresh and logout when browser origin metadata is missing", async () => {
    for (const endpoint of ["/refresh", "/logout"]) {
      const response = await request(app)
        .post(`/api/v1/auth${endpoint}`)
        .type("form")
        .send({});

      expect(response.status).toBe(403);
    }
  });
});

describe("request middleware dependency compatibility", () => {
  it("parses a gzipped JSON login before Zod validation", async () => {
    const loginSpy = vi.spyOn(authService, "login").mockResolvedValue(session);
    const compressedRequest = request(app)
      .post("/api/v1/auth/login")
      .set("Origin", allowedOrigin)
      .set("Content-Type", "application/json")
      .set("Content-Encoding", "gzip");
    compressedRequest.write(
      gzipSync(Buffer.from(JSON.stringify(loginPayload))),
    );
    const response = await compressedRequest;

    expect(response.status).toBe(200);
    expect(loginSpy).toHaveBeenCalledWith(
      loginPayload.email,
      loginPayload.password,
    );
  });

  it("parses URL-encoded login fields before Zod validation", async () => {
    const loginSpy = vi.spyOn(authService, "login").mockResolvedValue(session);
    const response = await request(app)
      .post("/api/v1/auth/login")
      .set("Origin", allowedOrigin)
      .type("form")
      .send(loginPayload);

    expect(response.status).toBe(200);
    expect(loginSpy).toHaveBeenCalledWith(
      loginPayload.email,
      loginPayload.password,
    );
  });

  it("keeps Zod validation errors at HTTP 400 without calling authentication", async () => {
    const loginSpy = vi.spyOn(authService, "login").mockResolvedValue(session);
    const response = await request(app)
      .post("/api/v1/auth/login")
      .set("Origin", allowedOrigin)
      .send({ email: "not-an-email", password: 42 });

    expect(response.status).toBe(400);
    expect(response.body.message).toBe("Validation failed");
    expect(loginSpy).not.toHaveBeenCalled();
  });

  it("compresses large responses when the client accepts gzip", async () => {
    const compressionApp = express();
    compressionApp.use(compression());
    compressionApp.get("/", (_req, res) => {
      res.json({ payload: "compressible-response".repeat(300) });
    });

    const response = await request(compressionApp)
      .get("/")
      .set("Accept-Encoding", "gzip");

    expect(response.headers["content-encoding"]).toBe("gzip");
  });
});

describe("authentication cookies", () => {
  it("sets a secure HttpOnly refresh cookie without returning its token", async () => {
    vi.spyOn(authService, "login").mockResolvedValue(session);

    const response = await request(app)
      .post("/api/v1/auth/login")
      .set("Origin", allowedOrigin)
      .send(loginPayload);

    expect(response.status).toBe(200);
    expect(response.headers["set-cookie"][0]).toContain(
      `refresh_token=${testRefreshToken}`,
    );
    expect(response.headers["set-cookie"][0]).toContain("HttpOnly");
    expect(response.headers["set-cookie"][0]).toContain("Secure");
    expect(response.headers["set-cookie"][0]).toContain("SameSite=None");
    expect(response.headers["set-cookie"][0]).toContain("Path=/api/v1");
    const maxAgeMatch =
      response.headers["set-cookie"][0].match(/Max-Age=(\d+)/);
    expect(Number(maxAgeMatch?.[1])).toBeGreaterThan(604790);
    expect(Number(maxAgeMatch?.[1])).toBeLessThanOrEqual(604800);
    expect(JSON.stringify(response.body)).toContain(testAccessToken);
    expect(JSON.stringify(response.body)).not.toContain(testRefreshToken);
  });

  it("refreshes with the cookie and returns only the access token in JSON", async () => {
    vi.spyOn(authService, "refresh").mockResolvedValue(session);

    const response = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Origin", allowedOrigin)
      .set(
        "Cookie",
        `refresh_token=${jwt.sign(
          { employeeId: "employee-test-id", role: "ADMIN" },
          "security-test-refresh-secret-0000000000",
          { expiresIn: "7d" },
        )}`,
      );

    expect(response.status).toBe(200);
    expect(response.headers["set-cookie"][0]).toContain(
      `refresh_token=${testRefreshToken}`,
    );
    expect(JSON.stringify(response.body)).toContain(testAccessToken);
    expect(JSON.stringify(response.body)).not.toContain(testRefreshToken);
  });

  it("clears the refresh cookie using the same security attributes", async () => {
    const response = await request(app)
      .post("/api/v1/auth/logout")
      .set("Origin", allowedOrigin)
      .send({});

    expect(response.status).toBe(200);
    const clearCookie = response.headers["set-cookie"][0];
    expect(clearCookie).toContain("refresh_token=");
    expect(clearCookie).toContain("HttpOnly");
    expect(clearCookie).toContain("Secure");
    expect(clearCookie).toContain("SameSite=None");
    expect(clearCookie).toContain("Path=/api/v1");
    expect(clearCookie).toMatch(/Expires=Thu, 01 Jan 1970/i);
  });

  it("forces Secure whenever SameSite=None is configured", async () => {
    const { env } = await import("../../src/config/env");
    const originalNodeEnv = env.NODE_ENV;
    env.NODE_ENV = "development";

    try {
      expect(authService.getCookieOptions(testRefreshToken)).toMatchObject({
        httpOnly: true,
        secure: true,
        sameSite: "none",
        path: "/api/v1",
      });
    } finally {
      env.NODE_ENV = originalNodeEnv;
    }
  });
});

describe("sensitive logging", () => {
  it("redacts credentials, tokens, and cookie headers in structured logs", () => {
    const chunks: string[] = [];
    const stream = new Writable({
      write(chunk, _encoding, callback) {
        chunks.push(chunk.toString());
        callback();
      },
    });
    const testLogger = pino(loggerOptions, stream);

    testLogger.info({
      password: "password-marker",
      accessToken: "access-marker",
      refresh_token: "refresh-cookie-marker",
      req: {
        headers: {
          authorization: "authorization-marker",
          cookie: "cookie-marker",
          "set-cookie": "set-cookie-marker",
        },
        cookies: {
          refresh_token: "nested-refresh-cookie-marker",
        },
        body: {
          refreshToken: "refresh-marker",
        },
      },
      databaseUrl: "database-marker",
      DB_SSL_CA: "database-ca-marker",
    });

    const log = chunks.join("");
    for (const marker of [
      "password-marker",
      "access-marker",
      "authorization-marker",
      "cookie-marker",
      "set-cookie-marker",
      "refresh-marker",
      "refresh-cookie-marker",
      "nested-refresh-cookie-marker",
      "database-marker",
      "database-ca-marker",
    ]) {
      expect(log).not.toContain(marker);
    }
    expect(log).toContain("[Redacted]");
  });

  it("exposes only safe error type and code metadata", () => {
    const error = Object.assign(new Error("secret-bearing error message"), {
      code: "P1001",
    });

    expect(getSafeErrorMetadata(error)).toEqual({
      errorType: "Error",
      errorCode: "P1001",
    });
    expect(JSON.stringify(getSafeErrorMetadata(error))).not.toContain(
      "secret-bearing",
    );
  });
});

describe("administrator bootstrap validation", () => {
  it("requires bootstrap values without exposing a supplied password", () => {
    expect(() =>
      parseSeedAdminConfig({
        SEED_ADMIN_NAME: "Admin",
        SEED_ADMIN_EMAIL: "admin@example.test",
      }),
    ).toThrow(SeedConfigurationError);
    expect(() =>
      parseSeedAdminConfig({
        SEED_ADMIN_NAME: "Admin",
        SEED_ADMIN_EMAIL: "admin@example.test",
        SEED_ADMIN_PASSWORD: "short",
      }),
    ).toThrow(/SEED_ADMIN_PASSWORD/);
  });

  it("enforces bcrypt's byte limit and normalizes the configured email", () => {
    expect(() =>
      parseSeedAdminConfig({
        SEED_ADMIN_NAME: " Admin ",
        SEED_ADMIN_EMAIL: "ADMIN@example.test",
        SEED_ADMIN_PASSWORD: "😀".repeat(19),
      }),
    ).toThrow(/SEED_ADMIN_PASSWORD/);

    expect(
      parseSeedAdminConfig({
        SEED_ADMIN_NAME: " Admin ",
        SEED_ADMIN_EMAIL: "ADMIN@example.test",
        SEED_ADMIN_PASSWORD: "a".repeat(72),
      }),
    ).toEqual({
      name: "Admin",
      email: "admin@example.test",
      password: "a".repeat(72),
    });
  });
});

describe("trusted proxy rate-limit keys", () => {
  const requestWith = (
    remoteAddress: string,
    headers: Record<string, string>,
  ) => ({
    socket: { remoteAddress },
    get: (name: string) => headers[name.toLowerCase()],
  });

  it("ignores forged forwarding headers when the socket peer is not trusted", () => {
    const untrustedProxies = new BlockList();
    const getKey = createRateLimitKeyGenerator(untrustedProxies);
    const first = getKey(
      requestWith("203.0.113.4", {
        "x-real-ip": "198.51.100.1",
        "x-forwarded-for": "198.51.100.1",
      }),
    );
    const second = getKey(
      requestWith("203.0.113.4", {
        "x-real-ip": "198.51.100.2",
        "x-forwarded-for": "198.51.100.2",
      }),
    );

    expect(first).toBe(second);
  });

  it("uses X-Real-IP only when the socket peer is explicitly trusted", () => {
    const trustedProxies = new BlockList();
    trustedProxies.addAddress("203.0.113.9", "ipv4");
    const getKey = createRateLimitKeyGenerator(trustedProxies);

    const first = getKey(
      requestWith("203.0.113.9", { "x-real-ip": "198.51.100.1" }),
    );
    const second = getKey(
      requestWith("203.0.113.9", { "x-real-ip": "198.51.100.2" }),
    );

    expect(first).not.toBe(second);
  });
});
