import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";

import { createAuthRateLimiters } from "../src/middlewares/auth-rate-limit.middleware";

const { loginRateLimiter, refreshTokenRateLimiter } = createAuthRateLimiters(
  (req) => req.get("x-test-client") ?? "unknown-test-client",
);
const app = express();
app.set("trust proxy", false);
app.post("/login", loginRateLimiter, (req, res) => {
  if (req.header("x-test-login") === "success") {
    return res.status(200).json({ success: true });
  }

  return res.status(401).json({ success: false });
});
app.post("/refresh", refreshTokenRateLimiter, (_req, res) => {
  res.status(200).json({ success: true });
});

describe("authentication rate limits", () => {
  it("limits failed logins by Railway client IP and returns API and retry headers", async () => {
    const ip = "203.0.113.21";

    for (let attempt = 0; attempt < 60; attempt += 1) {
      const response = await request(app)
        .post("/login")
        .set("X-Test-Client", ip)
        .set("X-Forwarded-For", `198.51.100.${attempt + 1}`);

      expect(response.status).toBe(401);
    }

    const limited = await request(app)
      .post("/login")
      .set("X-Test-Client", ip)
      .set("X-Forwarded-For", "192.0.2.200");

    expect(limited.status).toBe(429);
    expect(limited.body).toEqual({
      success: false,
      message: "Too many authentication requests. Please try again later.",
    });
    expect(limited.headers["ratelimit"]).toBeDefined();
    expect(limited.headers["ratelimit-policy"]).toBeDefined();
    expect(limited.headers["retry-after"]).toBeDefined();
  });

  it("does not consume the failed-login quota for successful logins", async () => {
    for (let attempt = 0; attempt < 61; attempt += 1) {
      const response = await request(app)
        .post("/login")
        .set("X-Test-Client", "successful-login-client")
        .set("X-Test-Login", "success");

      expect(response.status).toBe(200);
    }

    const failedLogin = await request(app)
      .post("/login")
      .set("X-Test-Client", "successful-login-client");

    expect(failedLogin.status).toBe(401);
  });

  it("limits refresh requests separately", async () => {
    const ip = "203.0.113.23";

    for (let attempt = 0; attempt < 120; attempt += 1) {
      const response = await request(app)
        .post("/refresh")
        .set("X-Test-Client", ip);

      expect(response.status).toBe(200);
    }

    const limited = await request(app)
      .post("/refresh")
      .set("X-Test-Client", ip);

    expect(limited.status).toBe(429);
    expect(limited.headers["retry-after"]).toBeDefined();
  });
});
