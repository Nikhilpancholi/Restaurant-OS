import pino from "pino";
import { env } from "./env";

export const loggerOptions = {
  level: env.NODE_ENV === "production" ? "info" : "debug",
  redact: {
    paths: [
      "password",
      "passwordHash",
      "token",
      "accessToken",
      "refreshToken",
      "access_token",
      "refresh_token",
      "authorization",
      "cookie",
      "set-cookie",
      "DATABASE_URL",
      "DB_PASSWORD",
      "DB_USER",
      "DB_SSL_CA",
      "JWT_ACCESS_SECRET",
      "JWT_REFRESH_SECRET",
      "databaseUrl",
      "dbSslCa",
      "connectionString",
      "*.password",
      "*.passwordHash",
      "*.token",
      "*.accessToken",
      "*.refreshToken",
      "*.access_token",
      "*.refresh_token",
      "*.authorization",
      "*.cookie",
      "*.DATABASE_URL",
      "*.DB_PASSWORD",
      "*.DB_USER",
      "*.DB_SSL_CA",
      "*.JWT_ACCESS_SECRET",
      "*.JWT_REFRESH_SECRET",
      "*.databaseUrl",
      "*.connectionString",
      "req.headers.authorization",
      "req.headers.cookie",
      "req.headers['set-cookie']",
      "req.cookies.refresh_token",
      "req.body.password",
      "req.body.passwordHash",
      "req.body.accessToken",
      "req.body.refreshToken",
      "req.body.access_token",
      "req.body.refresh_token",
      "res.headers['set-cookie']",
      "session.tokens.accessToken",
      "session.tokens.refreshToken",
    ],
    censor: "[Redacted]",
  },
};

export const getSafeErrorMetadata = (error: unknown) => {
  const name =
    error instanceof Error && /^[A-Za-z0-9_.-]{1,64}$/.test(error.name)
      ? error.name
      : "UnknownError";
  const code =
    typeof error === "object" && error !== null && "code" in error
      ? error.code
      : undefined;
  const safeCode =
    (typeof code === "string" && /^[A-Za-z0-9_-]{1,32}$/.test(code)) ||
    (typeof code === "number" && Number.isSafeInteger(code))
      ? code
      : undefined;

  return {
    errorType: name,
    ...(safeCode !== undefined ? { errorCode: safeCode } : {}),
  };
};

export const logger = pino(loggerOptions);
