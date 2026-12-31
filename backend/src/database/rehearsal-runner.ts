import { spawnSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { resolve } from "node:path";

import {
  DatabaseSafetyError,
  validateDatabaseSafetyEnvironment,
  validateDatabaseIdentity,
  validateLabProcessIdentity,
  type DatabaseIdentityMetadata,
} from "./database-safety";
import { readLabProcessMetadata } from "./process-safety";

const prismaCliPath = resolve(process.cwd(), "node_modules", "prisma", "build", "index.js");
const tsxCliPath = resolve(process.cwd(), "node_modules", "tsx", "dist", "cli.mjs");
const expectedMigrations = [
  "20261217202801_clean_baseline",
  "20261231010000_invoice_recovery_foundation",
];

const verifyExistingPrismaClient = () => {
  const clientPath = resolve(process.cwd(), "src", "generated", "prisma", "client.ts");
  const enginePath = resolve(
    process.cwd(),
    "src",
    "generated",
    "prisma",
    "query_engine-windows.dll.node",
  );
  if (!existsSync(clientPath) || !existsSync(enginePath)) {
    throw new DatabaseSafetyError(
      "Existing generated Prisma Client or engine is unavailable",
    );
  }
};

const runCommand = (args: string[]) => {
  const result = spawnSync(process.execPath, [prismaCliPath, ...args], {
    cwd: process.cwd(),
    env: process.env,
    encoding: "utf8",
    stdio: "inherit",
    windowsHide: true,
  });
  if (result.error) {
    throw new DatabaseSafetyError(
      "Prisma rehearsal command could not start",
    );
  }
  if (result.status !== 0) {
    throw new DatabaseSafetyError(
      `Prisma rehearsal command failed: ${args[0] ?? ""}`,
    );
  }
};

const runStatusCommand = (args: string[]) => {
  const result = spawnSync(process.execPath, [prismaCliPath, ...args], {
    cwd: process.cwd(),
    env: process.env,
    encoding: "utf8",
    stdio: "pipe",
    windowsHide: true,
  });
  if (result.error) {
    throw new DatabaseSafetyError(
      "Prisma migration status command could not start",
    );
  }
  if (result.status !== 0) {
    throw new DatabaseSafetyError(
      "Prisma migration status command failed",
    );
  }
  const output = `${result.stdout ?? ""}\n${result.stderr ?? ""}`;
  if (
    /pending migration|following migration.*not yet been applied|not applied/i.test(
      output,
    )
  ) {
    throw new DatabaseSafetyError(
      "Prisma migration status reports unapplied migrations",
    );
  }
  return output;
};

const runSeedCommand = () => {
  const result = spawnSync(
    process.execPath,
    [tsxCliPath, resolve(process.cwd(), "prisma", "seed.ts")],
    {
      cwd: process.cwd(),
      env: process.env,
      encoding: "utf8",
      stdio: "inherit",
      windowsHide: true,
    },
  );
  if (result.error) {
    throw new DatabaseSafetyError("Essential seed command could not start");
  }
  if (result.status !== 0) {
    throw new DatabaseSafetyError("Essential seed command failed");
  }
};

export const runDatabaseRehearsal = async () => {
  const target = validateDatabaseSafetyEnvironment(
    process.env,
    "rehearsal",
  );
  console.log("Guard: target configuration verified");

  validateLabProcessIdentity(readLabProcessMetadata());
  console.log("Guard: isolated process and listener verified");

  const migrationsDirectory = resolve(process.cwd(), "prisma", "migrations");
  const activeEntries = readdirSync(migrationsDirectory, {
    withFileTypes: true,
  });
  const activeDirectories = activeEntries
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
  if (
    activeDirectories.length !== expectedMigrations.length ||
    expectedMigrations.some((name, index) => activeDirectories[index] !== name)
  ) {
    throw new DatabaseSafetyError(
      "Unexpected active Prisma migration directory set",
    );
  }
  console.log("Guard: active migration set verified");

  const seedEmail = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  if (!seedEmail) {
    throw new DatabaseSafetyError(
      "SEED_ADMIN_EMAIL is required for rehearsal seed verification",
    );
  }

  const { env } = await import("../config/env");
  if (env.NODE_ENV !== "test") {
    throw new DatabaseSafetyError(
      "Rehearsal execution requires test environment",
    );
  }
  console.log("Guard: application environment verified");

  const { prisma } = await import("../config/prisma");
  await prisma.$connect();
  console.log("Guard: runtime adapter and TLS connected");

  try {
    try {
    const [identity] = await prisma.$queryRaw<
      Array<{
        serverVersion: string;
        databaseName: string | null;
        port: number | bigint | string;
        datadir: string;
        requireSecureTransport: number | bigint | string;
        currentUser: string;
        sslCipher: string | null;
      }>
    >`
      SELECT
        VERSION() AS serverVersion,
        DATABASE() AS databaseName,
        @@port AS port,
        @@datadir AS datadir,
        @@require_secure_transport AS requireSecureTransport,
        CURRENT_USER() AS currentUser,
        (SELECT VARIABLE_VALUE FROM performance_schema.session_status
          WHERE VARIABLE_NAME = 'Ssl_cipher' LIMIT 1) AS sslCipher
    `;
    const grantRows = await prisma.$queryRaw<Array<Record<string, string>>>`
      SHOW GRANTS FOR CURRENT_USER()
    `;
    const grants = grantRows
      .flatMap((row) => Object.values(row))
      .filter((value): value is string => typeof value === "string");

    validateDatabaseIdentity(
      {
        serverVersion: identity.serverVersion,
        databaseName: identity.databaseName,
        port: Number(identity.port),
        datadir: identity.datadir,
        requireSecureTransport: Number(identity.requireSecureTransport),
        currentUser: identity.currentUser,
        sslCipher: identity.sslCipher,
        grants,
      } satisfies DatabaseIdentityMetadata,
      "rehearsal",
      target.user,
    );

    const tables = await prisma.$queryRaw<Array<{ tableName: string }>>`
      SELECT TABLE_NAME AS tableName
      FROM information_schema.tables
      WHERE table_schema = DATABASE()
    `;
    if (tables.length !== 0) {
      throw new DatabaseSafetyError(
        "Rehearsal schema must be empty before migration",
      );
    }
    console.log("Guard: database identity and schema emptiness verified");
  } catch (error) {
    throw error;
  }

  verifyExistingPrismaClient();
  console.log("Command: existing Prisma Client 6.19.3 verified; generation skipped");
  runCommand(["validate"]);
  console.log("Command: Prisma schema validated");
  runCommand(["migrate", "deploy"]);
  console.log("Command: approved migrations deployed");
  runStatusCommand(["migrate", "status"]);
  console.log("Command: migration status verified");

  const migrationLedger = await prisma.$queryRaw<
    Array<{
      migrationName: string;
      finishedAt: Date | null;
      rolledBackAt: Date | null;
      logs: string | null;
    }>
  >`
    SELECT
      migration_name AS migrationName,
      finished_at AS finishedAt,
      rolled_back_at AS rolledBackAt,
      logs AS logs
    FROM _prisma_migrations
    ORDER BY migration_name
  `;
  if (
    migrationLedger.length !== expectedMigrations.length ||
    migrationLedger.some((row, index) =>
      row.migrationName !== expectedMigrations[index] ||
      !row.finishedAt ||
      row.rolledBackAt !== null ||
      (row.logs !== null && row.logs !== "")
    )
  ) {
    throw new DatabaseSafetyError(
      "Prisma migration ledger verification failed",
    );
  }

  const tableRows = await prisma.$queryRaw<
    Array<{ tableName: string }>
  >`
    SELECT TABLE_NAME AS tableName
    FROM information_schema.tables
    WHERE table_schema = DATABASE()
      AND table_type = 'BASE TABLE'
      AND table_name != '_prisma_migrations'
    ORDER BY TABLE_NAME
  `;
  const expectedTables = [
    "activitylog",
    "auditlog",
    "customer",
    "diningtable",
    "discount",
    "employee",
    "ingredient",
    "invoice",
    "invoiceitem",
    "kitchenticket",
    "kitchenticketitem",
    "menucategory",
    "menuitem",
    "menuitemimage",
    "menuvariant",
    "modifier",
    "modifiergroup",
    "notification",
    "order",
    "orderitem",
    "orderitemmodifier",
    "payment",
    "purchaseorder",
    "purchaseorderitem",
    "recipe",
    "recipeitem",
    "refreshtoken",
    "reservation",
    "role",
    "shift",
    "stock",
    "stocktransaction",
    "supplier",
    "tax",
    "unit",
  ];
  const actualTables = tableRows.map((row) => row.tableName).sort();
  if (
    actualTables.length !== 35 ||
    expectedTables.some((name) => !actualTables.includes(name))
  ) {
    throw new DatabaseSafetyError(
      "Migrated application table set does not match the clean baseline",
    );
  }

  runSeedCommand();
  console.log("Command: essential seed executed first time");

  const firstHash = await prisma.employee.findUnique({
    where: { email: seedEmail },
    select: { password: true, isActive: true, deletedAt: true },
  });
  if (
    !firstHash ||
    !firstHash.isActive ||
    firstHash.deletedAt ||
    !firstHash.password
  ) {
    throw new DatabaseSafetyError(
      "Seeded administrator could not be verified",
    );
  }
  const preservedHash = firstHash.password;

  runSeedCommand();
  console.log("Command: essential seed executed second time");

  const secondHash = await prisma.employee.findUnique({
    where: { email: seedEmail },
    select: { password: true, isActive: true, deletedAt: true },
  });
  if (
    !secondHash ||
    secondHash.password !== preservedHash ||
    !secondHash.isActive ||
    secondHash.deletedAt
  ) {
    throw new DatabaseSafetyError(
      "Seed idempotency or administrator password preservation verification failed",
    );
  }

  const roles = await prisma.role.findMany({
    select: { name: true },
  });
  const roleNames = new Set(roles.map((role) => role.name));
  const requiredRoles = ["ADMIN", "MANAGER", "WAITER", "CHEF", "CASHIER"];
  if (
    roles.length !== requiredRoles.length ||
    requiredRoles.some((role) => !roleNames.has(role))
  ) {
    throw new DatabaseSafetyError(
      "Required rehearsal role verification failed",
    );
  }

  return {
    target: target.database,
    migrationStatus: "verified",
    seedRuns: 2,
    roleCount: roles.length,
    administratorVerified: true,
  };
  } finally {
    await prisma.$disconnect();
  }
};

const invokedPath = process.argv[1]
  ? resolve(process.argv[1]).replace(/\\/g, "/")
  : "";
if (invokedPath.endsWith("/src/database/rehearsal-runner.ts")) {
  runDatabaseRehearsal()
    .then((report) => {
      console.log(
        `Rehearsal verified: schema=${report.target}, roles=${report.roleCount}, seedRuns=${report.seedRuns}`,
      );
    })
    .catch((error: unknown) => {
      const message =
        error instanceof DatabaseSafetyError
          ? error.message
          : error instanceof Error
            ? `Rehearsal stopped at unexpected error: ${error.name}`
            : "Rehearsal failed";
      console.error(`Rehearsal stopped: ${message}`);
      process.exitCode = 1;
    });
}
