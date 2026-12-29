import { readFile } from "node:fs/promises";
import path from "node:path";
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";

import {
  assertCompatDatabaseIdentity,
  compatTlsOptions,
  validateCompatEnvironment,
} from "./mariadb-compat.guard";

async function initialize() {
  validateCompatEnvironment();

  const { env } = await import("../src/config/env");
  validateCompatEnvironment({
    NODE_ENV: env.NODE_ENV,
    DATABASE_URL: env.DATABASE_URL,
    DB_HOST: env.DB_HOST,
    DB_PORT: env.DB_PORT,
    DB_USER: env.DB_USER,
    DB_PASSWORD: env.DB_PASSWORD,
    DB_NAME: env.DB_NAME,
    DB_SSL_CA: env.DB_SSL_CA,
    COMPAT_WRONG_CA: process.env.COMPAT_WRONG_CA,
    SHADOW_DATABASE_URL: process.env.SHADOW_DATABASE_URL,
  });

  const prisma = new PrismaClient({
    adapter: new PrismaMariaDb({
      host: env.DB_HOST,
      port: env.DB_PORT,
      user: env.DB_USER,
      password: env.DB_PASSWORD,
      database: env.DB_NAME,
      ssl: compatTlsOptions(env.DB_SSL_CA!.trim()),
      allowPublicKeyRetrieval: false,
      connectionLimit: 5,
    }),
  });
  await prisma.$connect();

  try {
    const [identity] = await prisma.$queryRaw<
      Array<{
        serverVersion: string;
        databaseName: string | null;
        port: number | bigint | string;
        dataDirectory: string;
        secureTransport: number | bigint | string;
        currentUser: string;
      }>
    >`
      SELECT
        VERSION() AS serverVersion,
        DATABASE() AS databaseName,
        @@port AS port,
        @@datadir AS dataDirectory,
        @@require_secure_transport AS secureTransport,
        CURRENT_USER() AS currentUser
    `;
    assertCompatDatabaseIdentity(identity);

    const [existing] = await prisma.$queryRaw<Array<{ tableCount: number | bigint }>>`
      SELECT COUNT(*) AS tableCount
      FROM information_schema.tables
      WHERE table_schema = DATABASE()
        AND table_type = 'BASE TABLE'
    `;
    if (Number(existing.tableCount) !== 0) {
      throw new Error("Refusing to apply the baseline to a non-empty compatibility database.");
    }

    const migrationPath = path.resolve(
      process.cwd(),
      "prisma/migrations/20261217202801_clean_baseline/migration.sql",
    );
    const migrationSql = await readFile(migrationPath, "utf8");
    const statements = migrationSql
      .split(";")
      .map((statement) => statement.replace(/^\s*--.*$/gm, "").trim())
      .filter(Boolean);
    const expectedTables = (migrationSql.match(/^\s*CREATE TABLE\b/gim) ?? []).length;

    if (statements.length === 0 || expectedTables === 0) {
      throw new Error("The tracked clean-baseline migration contains no schema statements.");
    }

    for (const statement of statements) {
      await prisma.$executeRawUnsafe(statement);
    }

    const [created] = await prisma.$queryRaw<Array<{ tableCount: number | bigint }>>`
      SELECT COUNT(*) AS tableCount
      FROM information_schema.tables
      WHERE table_schema = DATABASE()
        AND table_type = 'BASE TABLE'
    `;
    if (Number(created.tableCount) !== expectedTables) {
      throw new Error("Baseline migration did not create the expected table count.");
    }

    console.log(
      `Applied the tracked clean baseline: ${statements.length} statements, ${expectedTables} tables.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

initialize().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "Unknown initialization error.";
  console.error(`Compatibility baseline initialization failed: ${message}`);
  process.exitCode = 1;
});
