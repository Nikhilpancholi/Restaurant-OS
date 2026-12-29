import { afterAll, beforeAll } from "vitest";
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";

import {
  approvedCompatTarget,
  assertCompatDatabaseIdentity,
  compatTlsOptions,
  validateCompatEnvironment,
} from "./mariadb-compat.guard";

declare global {
  var prisma: PrismaClient | undefined;
}

validateCompatEnvironment();

const compatClient = new PrismaClient({
  adapter: new PrismaMariaDb({
    host: process.env.DB_HOST!,
    port: Number(process.env.DB_PORT),
    user: process.env.DB_USER!,
    password: process.env.DB_PASSWORD!,
    database: process.env.DB_NAME!,
    ssl: compatTlsOptions(process.env.DB_SSL_CA!.trim()),
    allowPublicKeyRetrieval: false,
    connectionLimit: 5,
  }),
});
global.prisma = compatClient;

let connected = false;
let identityVerified = false;

async function readAndAssertIdentity() {
  const [identity] = await compatClient.$queryRaw<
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
  return identity;
}

async function cleanupCompatibilityFixtures() {
  const employees = await compatClient.employee.findMany({
    where: { email: { startsWith: "compat_" } },
    select: { id: true },
  });
  const employeeIds = employees.map(({ id }) => id);
  const orders =
    employeeIds.length > 0
      ? await compatClient.order.findMany({
          where: { employeeId: { in: employeeIds } },
          select: { id: true },
        })
      : [];
  const orderIds = orders.map(({ id }) => id);
  const invoices =
    orderIds.length > 0
      ? await compatClient.invoice.findMany({
          where: { orderId: { in: orderIds } },
          select: { id: true },
        })
      : [];
  const invoiceIds = invoices.map(({ id }) => id);

  if (invoiceIds.length > 0) {
    await compatClient.payment.deleteMany({
      where: { invoiceId: { in: invoiceIds } },
    });
    await compatClient.invoiceItem.deleteMany({
      where: { invoiceId: { in: invoiceIds } },
    });
    await compatClient.invoice.deleteMany({
      where: { id: { in: invoiceIds } },
    });
  }
  if (orderIds.length > 0) {
    await compatClient.orderItem.deleteMany({
      where: { orderId: { in: orderIds } },
    });
    await compatClient.order.deleteMany({
      where: { id: { in: orderIds } },
    });
  }

  const categories = await compatClient.menuCategory.findMany({
    where: {
      OR: [
        { name: { startsWith: "compat_" } },
        { name: { startsWith: "Category compat_" } },
      ],
    },
    select: { id: true },
  });
  const categoryIds = categories.map(({ id }) => id);
  const menuItems =
    categoryIds.length > 0
      ? await compatClient.menuItem.findMany({
          where: { categoryId: { in: categoryIds } },
          select: { id: true },
        })
      : [];
  const menuItemIds = menuItems.map(({ id }) => id);

  if (menuItemIds.length > 0) {
    await compatClient.menuVariant.deleteMany({
      where: { menuItemId: { in: menuItemIds } },
    });
    await compatClient.menuItem.deleteMany({
      where: { id: { in: menuItemIds } },
    });
  }
  if (categoryIds.length > 0) {
    await compatClient.menuCategory.deleteMany({
      where: { id: { in: categoryIds } },
    });
  }

  await compatClient.customer.deleteMany({
    where: { name: { startsWith: "Café 🍽️ compat_" } },
  });
  await compatClient.diningTable.deleteMany({
    where: { tableNumber: { startsWith: "compat_" } },
  });
  await compatClient.employee.deleteMany({
    where: { id: { in: employeeIds } },
  });
  await compatClient.tax.deleteMany({
    where: { name: { startsWith: "compat_" } },
  });
  await compatClient.discount.deleteMany({
    where: { name: { startsWith: "compat_" } },
  });
  await compatClient.role.deleteMany({
    where: { name: { startsWith: "compat_" } },
  });

  const fixtureRoles = await compatClient.role.findMany({
    where: {
      name: { in: ["ADMIN", "CASHIER"] },
      description: "Disposable compatibility fixture",
    },
    select: { id: true },
  });
  for (const role of fixtureRoles) {
    if ((await compatClient.employee.count({ where: { roleId: role.id } })) === 0) {
      await compatClient.role.delete({ where: { id: role.id } });
    }
  }
}

beforeAll(async () => {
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

  const { prisma } = await import("../src/config/prisma");
  if (prisma !== compatClient) {
    throw new Error("The application singleton did not use the guarded compatibility client.");
  }
  await compatClient.$connect();
  connected = true;
  const identity = await readAndAssertIdentity();
  if (identity.databaseName !== approvedCompatTarget.database) {
    throw new Error("Compatibility database identity check failed.");
  }
  identityVerified = true;
  await cleanupCompatibilityFixtures();
});

afterAll(async () => {
  try {
    if (connected && identityVerified) {
      await readAndAssertIdentity();
      await cleanupCompatibilityFixtures();
    }
  } finally {
    if (connected) await compatClient.$disconnect();
  }
});
