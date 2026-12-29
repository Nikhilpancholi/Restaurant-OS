// const { PrismaClient } = require("@prisma/client");

// const prisma = new PrismaClient();

// module.exports = prisma;

import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "../generated/prisma/client";
import { env } from "./env";

const databaseSslCa = env.DB_SSL_CA?.trim();

if (env.NODE_ENV === "production" && !databaseSslCa) {
  throw new Error(
    "DB_SSL_CA is required in production to verify the MySQL server certificate.",
  );
}

const adapter = new PrismaMariaDb({
  host: env.DB_HOST,
  port: env.DB_PORT,
  user: env.DB_USER,
  password: env.DB_PASSWORD,
  database: env.DB_NAME,
  ...(databaseSslCa
    ? {
        ssl: {
          ca: databaseSslCa,
          rejectUnauthorized: true,
        },
      }
    : {}),
  allowPublicKeyRetrieval: !databaseSslCa,

  connectionLimit: 5,
});

declare global {
  var prisma: PrismaClient | undefined;
}

export const prisma =
  global.prisma ??
  new PrismaClient({
    adapter,
    log:
      env.NODE_ENV === "development" ? ["query", "warn", "error"] : ["error"],
  });

if (env.NODE_ENV !== "production") {
  global.prisma = prisma;
}

/*
Why this pattern?

Without it, every hot reload creates a new database connection.

Eventually you'll see errors like:

Too many connections

This singleton pattern is the recommended approach for development.
*/
