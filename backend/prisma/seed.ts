import { prisma } from "../src/config/prisma";
import bcrypt from "bcrypt";
import { env } from "../src/config";
import {
  parseSeedAdminConfig,
  SeedConfigurationError,
} from "../src/config/seed-admin";

async function main() {
  const seedAdmin = parseSeedAdminConfig(process.env);
  await prisma.$connect();
  console.log("✅ Prisma connected");

  console.log("🌱 Starting database seed...");

  const roles = [
    {
      name: "ADMIN",
      description: "Full system access",
    },
    {
      name: "MANAGER",
      description: "Restaurant management access",
    },
    {
      name: "WAITER",
      description: "Order and table management access",
    },
    {
      name: "CHEF",
      description: "Kitchen operations access",
    },
    {
      name: "CASHIER",
      description: "Billing and payment access",
    },
  ];

  for (const role of roles) {
    await prisma.role.upsert({
      where: { name: role.name },
      update: {
        description: role.description,
      },
      create: role,
    });
  }

  await prisma.$transaction(async (transaction) => {
    await transaction.$queryRaw<{ id: string }[]>`
      SELECT id FROM \`role\` WHERE name = 'ADMIN' FOR UPDATE
    `;

    const adminRole = await transaction.role.findUniqueOrThrow({
      where: { name: "ADMIN" },
    });
    const existingConfiguredEmployee = await transaction.employee.findUnique({
      where: { email: seedAdmin.email },
      select: {
        deletedAt: true,
        isActive: true,
        role: { select: { name: true } },
      },
    });

    if (existingConfiguredEmployee) {
      if (existingConfiguredEmployee.role.name !== "ADMIN") {
        throw new SeedConfigurationError(
          "SEED_ADMIN_EMAIL is already assigned to a non-administrator employee.",
        );
      }

      if (existingConfiguredEmployee.deletedAt) {
        throw new SeedConfigurationError(
          "SEED_ADMIN_EMAIL belongs to a soft-deleted administrator; use an authorized recovery process or choose another email.",
        );
      }

      console.log(
        existingConfiguredEmployee.isActive
          ? "Configured administrator already exists; credentials were left unchanged."
          : "Configured administrator exists but is inactive; account and credentials were left unchanged.",
      );
      return;
    }

    const existingAdministrator = await transaction.employee.findFirst({
      where: { roleId: adminRole.id, deletedAt: null },
      select: { id: true, isActive: true },
    });

    if (existingAdministrator) {
      console.log(
        existingAdministrator.isActive
          ? "An administrator already exists; no additional administrator was created."
          : "An inactive administrator record exists; no additional administrator was created.",
      );
      return;
    }

    const passwordHash = await bcrypt.hash(
      seedAdmin.password,
      env.BCRYPT_SALT_ROUNDS,
    );

    await transaction.employee.create({
      data: {
        name: seedAdmin.name,
        email: seedAdmin.email,
        password: passwordHash,
        roleId: adminRole.id,
        isActive: true,
      },
    });

    console.log("Initial administrator created from bootstrap configuration.");
  });

  console.log("✅ Roles created");
}

main()
  .catch((error: unknown) => {
    if (error instanceof SeedConfigurationError) {
      console.error(`Seed failed: ${error.message}`);
    } else {
      const errorType = error instanceof Error ? error.name : "UnknownError";
      console.error(
        `Seed failed (${errorType}); sensitive error details were omitted.`,
      );
    }

    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

/*
Name	Email	Role
Rahul Sharma	manager@restaurantos.com	MANAGER
Priya Verma	cashier@restaurantos.com	CASHIER
Amit Patel	chef@restaurantos.com	CHEF
Rohit Singh	waiter@restaurantos.com	WAITER
*/
