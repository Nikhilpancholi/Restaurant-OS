import { env } from "./env";

export const configuredOrigins = env.CORS_ALLOWED_ORIGINS.split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

if (configuredOrigins.some((origin) => origin.includes("*"))) {
  throw new Error(
    "CORS_ALLOWED_ORIGINS must contain exact origins, not wildcards",
  );
}

const isDevelopmentOrigin = (origin: string) =>
  /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);

export const isAllowedOrigin = (origin: string) =>
  origin !== "null" &&
  (configuredOrigins.includes(origin) ||
    (env.NODE_ENV !== "production" && isDevelopmentOrigin(origin)));
