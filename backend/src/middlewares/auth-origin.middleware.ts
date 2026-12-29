import type { RequestHandler } from "express";
import { isAllowedOrigin } from "../config/origins";

const rejectOrigin: RequestHandler = (_req, res) => {
  res.status(403).json({
    success: false,
    message: "Request origin is not allowed.",
  });
};

export const requireTrustedAuthOrigin: RequestHandler = (req, res, next) => {
  const origin = req.get("origin");
  if (origin !== undefined) {
    if (origin === "null" || !isAllowedOrigin(origin)) {
      return rejectOrigin(req, res, next);
    }

    return next();
  }

  const referer = req.get("referer");
  if (referer !== undefined) {
    try {
      if (!isAllowedOrigin(new URL(referer).origin)) {
        return rejectOrigin(req, res, next);
      }
      return next();
    } catch {
      return rejectOrigin(req, res, next);
    }
  }

  if (req.is("application/json")) {
    return next();
  }

  return rejectOrigin(req, res, next);
};
