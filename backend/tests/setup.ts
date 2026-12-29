import { afterAll, beforeAll } from "vitest";

import {
  validateDatabaseSafetyEnvironment,
  validateLabProcessIdentity,
  validateDatabaseIdentity,
  type DatabaseIdentityMetadata,
} from "../src/database/database-safety";
import { readLabProcessMetadata } from "../src/database/process-safety";

const target = validateDatabaseSafetyEnvironment(
  process.env,
  "integration",
);

let identityVerified = false;

beforeAll(async () => {
  validateLabProcessIdentity(readLabProcessMetadata());

  const { prisma } = await import("../src/config/prisma");
  await prisma.$connect();

  try {
    const [identity] = await prisma.$queryRaw<
      Array<{
        serverVersion: string;
        databaseName: string | null;
        port: number;
        datadir: string;
        requireSecureTransport: number;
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
        ...identity,
        port: Number(identity.port),
        requireSecureTransport: Number(identity.requireSecureTransport),
        grants,
      } satisfies DatabaseIdentityMetadata,
      "integration",
      target.user,
    );
    identityVerified = true;
  } catch (error) {
    await prisma.$disconnect();
    throw error;
  }
});

afterAll(async () => {
  if (!identityVerified) {
    return;
  }
  const { prisma } = await import("../src/config/prisma");
  await prisma.$disconnect();
});
