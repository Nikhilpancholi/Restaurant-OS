import { Router } from "express";

import { validate } from "../../middlewares/validate.middleware";
import { requireAuth } from "../../middlewares/auth.middleware";
import { requireTrustedAuthOrigin } from "../../middlewares/auth-origin.middleware";
import {
  loginRateLimiter,
  refreshTokenRateLimiter,
} from "../../middlewares/auth-rate-limit.middleware";

import { login, logout, me, refresh } from "./auth.controller";
import { loginSchema } from "./auth.validation";

const router = Router();

router.post(
  "/login",
  requireTrustedAuthOrigin,
  loginRateLimiter,
  validate(loginSchema),
  login,
);
router.post(
  "/refresh",
  requireTrustedAuthOrigin,
  refreshTokenRateLimiter,
  refresh,
);
router.post(
  "/logout",
  requireTrustedAuthOrigin,
  refreshTokenRateLimiter,
  logout,
);
router.get("/me", requireAuth, me);

export default router;
