import {
  assertCompatDatabaseIdentity,
  validateCompatEnvironment,
} from "./mariadb-compat.guard";

async function probeApplicationConfiguration() {
  validateCompatEnvironment();

  const { prisma } = await import("../src/config/prisma");
  try {
    await prisma.$connect();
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
    console.log("Application Prisma configuration connected to the approved MySQL instance.");
  } finally {
    await prisma.$disconnect();
  }
}

probeApplicationConfiguration().catch((error: unknown) => {
  const message =
    error instanceof Error
      ? error.message.replace(process.env.DB_PASSWORD ?? "", "[redacted]")
      : "Unknown application adapter error.";
  console.error(`Application Prisma configuration probe failed: ${message}`);
  process.exitCode = 1;
});
