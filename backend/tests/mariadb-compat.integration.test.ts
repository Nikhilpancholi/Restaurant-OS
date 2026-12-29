import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";

import mariadb from "mariadb";
import { Prisma, PrismaClient } from "../src/generated/prisma/client";
import { prisma } from "../src/config/prisma";
import { billingService } from "../src/modules/billing/billing.service";
import type { BillingActor } from "../src/modules/billing/billing.types";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import {
  compatTlsOptions,
  validateCompatEnvironment,
} from "./mariadb-compat.guard";
import { describe, expect, it } from "vitest";

validateCompatEnvironment();

const unique = () => `compat_${randomUUID().replace(/-/g, "")}`;
const connectionConfig = () => ({
  host: process.env.DB_HOST!,
  port: Number(process.env.DB_PORT),
  user: process.env.DB_USER!,
  password: process.env.DB_PASSWORD!,
  database: process.env.DB_NAME!,
  ssl: compatTlsOptions(process.env.DB_SSL_CA!),
  allowPublicKeyRetrieval: false,
  connectionLimit: 1,
});

const connectorConfig = () => ({
  host: process.env.DB_HOST!,
  port: Number(process.env.DB_PORT),
  user: process.env.DB_USER!,
  password: process.env.DB_PASSWORD!,
  database: process.env.DB_NAME!,
  allowPublicKeyRetrieval: false,
});

function makeActor(roleName: "ADMIN" | "CASHIER") {
  return (async () => {
    let role = await prisma.role.findUnique({ where: { name: roleName } });
    const createdRole = role === null;
    if (!role) {
      role = await prisma.role.create({
        data: {
          name: roleName,
          description: "Disposable compatibility fixture",
        },
      });
    }
    const employee = await prisma.employee.create({
      data: {
        roleId: role.id,
        name: `${roleName} ${unique()}`,
        email: `${unique()}@example.invalid`,
        password: "compatibility-fixture-only",
        isActive: true,
      },
    });

    const actor: BillingActor = {
      id: employee.id,
      name: employee.name,
      email: employee.email,
      phone: employee.phone,
      isActive: employee.isActive,
      role: {
        id: role.id,
        name: role.name,
        description: role.description,
      },
    };

    return { actor, employeeId: employee.id, roleId: role.id, createdRole };
  })();
}

async function createOrderFixture(
  actor: BillingActor,
  options: { quantity?: number; price?: string; orderType?: "DINE_IN" | "TAKEAWAY" | "DELIVERY" } = {},
) {
  const suffix = unique();
  const category = await prisma.menuCategory.create({
    data: { name: `Category ${suffix}`, isActive: true },
  });
  const menuItem = await prisma.menuItem.create({
    data: {
      categoryId: category.id,
      name: `Item ${suffix}`,
      isAvailable: true,
    },
  });
  const variant = await prisma.menuVariant.create({
    data: {
      menuItemId: menuItem.id,
      name: `Variant ${suffix}`,
      price: options.price ?? "25.00",
      isDefault: true,
    },
  });
  const quantity = options.quantity ?? 1;
  const price = options.price ?? "25.00";
  const order = await prisma.order.create({
    data: {
      employeeId: actor.id,
      orderType: options.orderType ?? "TAKEAWAY",
      status: "COMPLETED",
      totalAmount: new Prisma.Decimal(price).mul(quantity),
      items: {
        create: [{ variantId: variant.id, quantity, price }],
      },
    },
    include: { items: true },
  });

  return {
    orderId: order.id,
    orderItemId: order.items[0].id,
    employeeId: actor.id,
    categoryId: category.id,
    menuItemId: menuItem.id,
    variantId: variant.id,
  };
}

async function cleanupOrderFixture(
  fixture: Awaited<ReturnType<typeof createOrderFixture>>,
) {
  const invoices = await prisma.invoice.findMany({
    where: { orderId: fixture.orderId },
    select: { id: true },
  });
  const invoiceIds = invoices.map(({ id }) => id);

  if (invoiceIds.length > 0) {
    await prisma.payment.deleteMany({ where: { invoiceId: { in: invoiceIds } } });
    await prisma.invoiceItem.deleteMany({ where: { invoiceId: { in: invoiceIds } } });
    await prisma.invoice.deleteMany({ where: { id: { in: invoiceIds } } });
  }

  await prisma.orderItem.deleteMany({ where: { orderId: fixture.orderId } });
  await prisma.order.deleteMany({ where: { id: fixture.orderId } });
  await prisma.menuVariant.deleteMany({ where: { id: fixture.variantId } });
  await prisma.menuItem.deleteMany({ where: { id: fixture.menuItemId } });
  await prisma.menuCategory.deleteMany({ where: { id: fixture.categoryId } });
}

async function attemptConnect(client: PrismaClient) {
  let failure: unknown;
  try {
    await client.$connect();
    await client.$queryRaw`SELECT 1`;
  } catch (error) {
    failure = error;
  } finally {
    await client.$disconnect();
  }

  return failure instanceof Error
    ? `${failure.name}: ${failure.message}`
    : String(failure);
}

async function connectorFailure(
  ssl: ReturnType<typeof compatTlsOptions> | false,
  allowPublicKeyRetrieval = false,
) {
  let close: (() => Promise<void>) | undefined;
  let failure: unknown;
  try {
    const connection = await mariadb.createConnection({
      ...connectorConfig(),
      ssl,
      allowPublicKeyRetrieval,
      connectTimeout: 5000,
    });
    close = () => connection.end();
    await connection.query("SELECT 1");
  } catch (error) {
    failure = error;
  } finally {
    await close?.();
  }

  if (failure instanceof Error) {
    const message = failure.message.replace(
      process.env.DB_PASSWORD!,
      "[redacted]",
    );
    const code =
      "code" in failure && failure.code ? String(failure.code) : failure.name;
    return `${code}: ${message}`;
  }
  return String(failure);
}

describe("Prisma MariaDB adapter compatibility on the isolated MySQL instance", () => {
  it("uses verified TLS, reuses transaction connections and respects the pool limit", async () => {
    const [tlsStatus] = await prisma.$queryRaw<
      Array<{ Variable_name: string; Value: string }>
    >`SHOW SESSION STATUS LIKE 'Ssl_cipher'`;
    expect(tlsStatus?.Value).toBeTruthy();

    const transactionConnectionIds = await prisma.$transaction(async (tx) => {
      const [first] = await tx.$queryRaw<
        Array<{ connectionId: number | bigint }>
      >`SELECT CONNECTION_ID() AS connectionId`;
      const [second] = await tx.$queryRaw<
        Array<{ connectionId: number | bigint }>
      >`SELECT CONNECTION_ID() AS connectionId`;
      return [String(first.connectionId), String(second.connectionId)];
    });
    expect(transactionConnectionIds[0]).toBe(transactionConnectionIds[1]);

    const results = await Promise.all(
      Array.from({ length: 12 }, async (_, sequence) => {
        const [row] = await prisma.$queryRaw<
          Array<{ sequence: number; connectionId: number | bigint }>
        >`SELECT ${sequence} AS sequence, CONNECTION_ID() AS connectionId, SLEEP(0.02) AS delay`;
        return { sequence: Number(row.sequence), connectionId: String(row.connectionId) };
      }),
    );

    expect(results.map(({ sequence }) => sequence).sort((a, b) => a - b)).toEqual(
      Array.from({ length: 12 }, (_, index) => index),
    );
    expect(new Set(results.map(({ connectionId }) => connectionId)).size).toBeLessThanOrEqual(5);

    const secondaryClient = new PrismaClient({
      adapter: new PrismaMariaDb({
        ...connectionConfig(),
      }),
    });
    await secondaryClient.$connect();
    await expect(secondaryClient.$queryRaw`SELECT 1`).resolves.toBeDefined();
    await secondaryClient.$disconnect();
    await expect(prisma.$queryRaw`SELECT 1`).resolves.toBeDefined();
  });

  it("recovers the application adapter pool after a bounded socket query timeout", async () => {
    const timeoutClient = new PrismaClient({
      adapter: new PrismaMariaDb({
        ...connectionConfig(),
        connectionLimit: 1,
        socketTimeout: 1000,
      }),
    });

    try {
      await timeoutClient.$connect();
      await timeoutClient.$queryRaw`SELECT CONNECTION_ID()`;
      let timeoutError: unknown;
      try {
        await timeoutClient.$queryRaw`SELECT SLEEP(2.5)`;
      } catch (error) {
        timeoutError = error;
      }
      expect(String(timeoutError)).toMatch(/timeout|socket|connection closed|connection lost/i);

      await new Promise((resolve) => setTimeout(resolve, 1700));
      const [recovered] = await timeoutClient.$queryRaw<
        Array<{ value: number }>
      >`SELECT 1 AS value`;
      expect(Number(recovered.value)).toBe(1);
    } finally {
      await timeoutClient.$disconnect();
    }
  });

  it("round-trips relations, enums, nullable fields, DateTime and DECIMAL while mapping constraint errors", async () => {
    const suffix = unique();
    const role = await prisma.role.create({
      data: { name: suffix, description: null },
    });
    let employeeId: string | undefined;
    let customerId: string | undefined;
    let tableId: string | undefined;
    let categoryId: string | undefined;
    let menuItemId: string | undefined;
    let variantId: string | undefined;

    try {
      const employee = await prisma.employee.create({
        data: {
          roleId: role.id,
          name: "Unicode Test",
          email: `${suffix}@example.invalid`,
          password: "compatibility-fixture-only",
          phone: null,
        },
      });
      employeeId = employee.id;

      const expectedDate = new Date("2026-01-02T03:04:05.678Z");
      const customer = await prisma.customer.create({
        data: {
          name: `Café 🍽️ ${suffix}`,
          phone: null,
          email: null,
          lastVisit: expectedDate,
        },
      });
      customerId = customer.id;

      const table = await prisma.diningTable.create({
        data: {
          tableNumber: suffix,
          capacity: 4,
          status: "RESERVED",
          floor: null,
        },
      });
      tableId = table.id;

      const category = await prisma.menuCategory.create({
        data: { name: `${suffix}_category`, description: null },
      });
      categoryId = category.id;
      const menuItem = await prisma.menuItem.create({
        data: { categoryId: category.id, name: "Café special", description: null },
      });
      menuItemId = menuItem.id;
      const variant = await prisma.menuVariant.create({
        data: {
          menuItemId: menuItem.id,
          name: "Maximum decimal",
          price: new Prisma.Decimal("99999999.99"),
          isDefault: true,
        },
      });
      variantId = variant.id;

      const reloadedCustomer = await prisma.customer.findUniqueOrThrow({
        where: { id: customer.id },
      });
      const reloadedVariant = await prisma.menuVariant.findUniqueOrThrow({
        where: { id: variant.id },
        include: { menuItem: { include: { category: true } } },
      });

      expect(reloadedCustomer.name).toBe(`Café 🍽️ ${suffix}`);
      expect(reloadedCustomer.phone).toBeNull();
      expect(reloadedCustomer.email).toBeNull();
      expect(reloadedCustomer.lastVisit?.toISOString()).toBe(expectedDate.toISOString());
      expect(reloadedVariant.price.toFixed(2)).toBe("99999999.99");
      expect(reloadedVariant.menuItem.category.id).toBe(category.id);
      expect((await prisma.diningTable.findUniqueOrThrow({ where: { id: table.id } })).status)
        .toBe("RESERVED");

      await expect(
        prisma.role.create({ data: { name: suffix, description: null } }),
      ).rejects.toMatchObject({ code: "P2002" });

      const foreignKeyFailure = await prisma.employee.create({
        data: {
          roleId: `missing_${suffix}`,
          name: "Invalid relation",
          email: `${unique()}@example.invalid`,
          password: "compatibility-fixture-only",
        },
      }).then(
        () => undefined,
        (error: unknown) => error,
      );
      expect(foreignKeyFailure).toBeInstanceOf(Error);
      expect(String(foreignKeyFailure)).toMatch(
        /foreign key constraint fails|Foreign key constraint failed|P2003/i,
      );

      const parameter = `quoted ' value; not SQL 🍕 ${suffix}`;
      const [raw] = await prisma.$queryRaw<Array<{ echoed: string }>>`
        SELECT ${parameter} AS echoed
      `;
      expect(raw.echoed).toBe(parameter);
    } finally {
      if (variantId) await prisma.menuVariant.deleteMany({ where: { id: variantId } });
      if (menuItemId) await prisma.menuItem.deleteMany({ where: { id: menuItemId } });
      if (categoryId) await prisma.menuCategory.deleteMany({ where: { id: categoryId } });
      if (customerId) await prisma.customer.deleteMany({ where: { id: customerId } });
      if (tableId) await prisma.diningTable.deleteMany({ where: { id: tableId } });
      if (employeeId) await prisma.employee.deleteMany({ where: { id: employeeId } });
      await prisma.role.deleteMany({ where: { id: role.id } });
    }
  });

  it("commits successful interactive transactions and rolls back intentional failures", async () => {
    const committedName = unique();
    const rollbackName = unique();
    let committedRoleId: string | undefined;

    try {
      committedRoleId = await prisma.$transaction(async (tx) => {
        const role = await tx.role.create({ data: { name: committedName } });
        await tx.$queryRaw`SELECT 1`;
        return role.id;
      });
      expect(
        await prisma.role.findUnique({ where: { name: committedName } }),
      ).not.toBeNull();

      await expect(
        prisma.$transaction(async (tx) => {
          await tx.role.create({ data: { name: rollbackName } });
          await tx.$queryRaw`SELECT 1`;
          throw new Error("compatibility rollback sentinel");
        }),
      ).rejects.toThrow("compatibility rollback sentinel");

      expect(await prisma.role.findUnique({ where: { name: rollbackName } })).toBeNull();
    } finally {
      if (committedRoleId) {
        await prisma.role.deleteMany({ where: { id: committedRoleId } });
      }
      await prisma.role.deleteMany({ where: { name: rollbackName } });
    }
  });

  it("generates immutable invoice snapshots and validates tax, discounts, payments and idempotency", async () => {
    const { actor, employeeId, roleId, createdRole } = await makeActor("ADMIN");
    const fixture = await createOrderFixture(actor, { quantity: 2, price: "30.00" });
    const tax = await prisma.tax.create({
      data: { name: unique(), rate: "10.00", isActive: true },
    });
    const percentageDiscount = await prisma.discount.create({
      data: { name: unique(), type: "PERCENTAGE", value: "10.00", isActive: true },
    });
    let flatFixture: Awaited<ReturnType<typeof createOrderFixture>> | undefined;
    let flatDiscountId: string | undefined;

    try {
      const invoice = await billingService.createInvoice(actor, {
        orderId: fixture.orderId,
        discountId: percentageDiscount.id,
        discountReason: "compatibility calculation",
      });
      expect(invoice.subtotal.toFixed(2)).toBe("60.00");
      expect(invoice.discountAmount.toFixed(2)).toBe("6.00");
      expect(invoice.taxAmount.toFixed(2)).toBe("5.40");
      expect(invoice.totalAmount.toFixed(2)).toBe("59.40");
      expect(invoice.items[0]).toMatchObject({
        itemName: expect.stringContaining("Item"),
        quantity: 2,
        unitPrice: new Prisma.Decimal("30.00"),
        lineSubtotal: new Prisma.Decimal("60.00"),
      });

      await prisma.orderItem.update({
        where: { id: fixture.orderItemId },
        data: { price: "99.00" },
      });
      await prisma.menuVariant.update({
        where: { id: fixture.variantId },
        data: { name: "Changed after invoice" },
      });
      const snapshot = await billingService.getInvoice(actor, invoice.id);
      expect(snapshot.items[0].unitPrice.toFixed(2)).toBe("30.00");
      expect(snapshot.items[0].lineSubtotal.toFixed(2)).toBe("60.00");
      expect(snapshot.items[0].variantName).not.toBe("Changed after invoice");

      await expect(
        billingService.createInvoice(actor, { orderId: fixture.orderId }),
      ).rejects.toThrow("Invoice already exists");

      const firstKey = unique();
      await billingService.recordPayment(actor, invoice.id, {
        amount: "10.00",
        method: "CASH",
        idempotencyKey: firstKey,
      });
      const firstPaymentId = (
        await prisma.payment.findUniqueOrThrow({
          where: { idempotencyKey: firstKey },
        })
      ).id;
      const repeatedPayment = await billingService.recordPayment(actor, invoice.id, {
        amount: "10.00",
        method: "CASH",
        idempotencyKey: firstKey,
      });
      expect(repeatedPayment.invoiceId).toBe(invoice.id);
      expect(
        (
          await prisma.payment.findUniqueOrThrow({
            where: { idempotencyKey: firstKey },
          })
        ).id,
      ).toBe(firstPaymentId);
      expect(await prisma.payment.count({ where: { invoiceId: invoice.id } })).toBe(1);

      await expect(
        billingService.recordPayment(actor, invoice.id, {
          amount: "10.00",
          method: "CARD",
          idempotencyKey: firstKey,
        }),
      ).rejects.toThrow("Idempotency key conflicts");
      await expect(
        billingService.recordPayment(actor, invoice.id, {
          amount: "50.00",
          method: "CASH",
          idempotencyKey: unique(),
        }),
      ).rejects.toThrow("Payment exceeds amount due");

      const partiallyPaid = await prisma.invoice.findUniqueOrThrow({
        where: { id: invoice.id },
      });
      expect(partiallyPaid.status).toBe("PARTIALLY_PAID");
      expect(partiallyPaid.amountPaid.toFixed(2)).toBe("10.00");
      expect(partiallyPaid.amountDue.toFixed(2)).toBe("49.40");

      await billingService.recordPayment(actor, invoice.id, {
        amount: "49.40",
        method: "UPI",
        idempotencyKey: unique(),
      });
      const paidInvoice = await prisma.invoice.findUniqueOrThrow({
        where: { id: invoice.id },
      });
      expect(paidInvoice.status).toBe("PAID");
      expect(paidInvoice.amountPaid.toFixed(2)).toBe("59.40");
      expect(paidInvoice.amountDue.toFixed(2)).toBe("0.00");
      expect(
        (await prisma.order.findUniqueOrThrow({ where: { id: fixture.orderId } })).status,
      ).toBe("PAID");
      expect(await prisma.payment.count({ where: { invoiceId: invoice.id } })).toBe(2);

      await prisma.tax.update({ where: { id: tax.id }, data: { isActive: false } });
      flatFixture = await createOrderFixture(actor, { price: "20.00" });
      const flatDiscount = await prisma.discount.create({
        data: { name: unique(), type: "FLAT", value: "10.00", isActive: true },
      });
      flatDiscountId = flatDiscount.id;
      const flatInvoice = await billingService.createInvoice(actor, {
        orderId: flatFixture.orderId,
        discountId: flatDiscount.id,
        discountReason: "compatibility flat discount",
      });
      expect(flatInvoice.discountAmount.toFixed(2)).toBe("10.00");
      expect(flatInvoice.taxAmount.toFixed(2)).toBe("0.00");
      expect(flatInvoice.totalAmount.toFixed(2)).toBe("10.00");
    } finally {
      if (flatFixture) await cleanupOrderFixture(flatFixture);
      await cleanupOrderFixture(fixture);
      if (flatDiscountId) await prisma.discount.deleteMany({ where: { id: flatDiscountId } });
      await prisma.discount.deleteMany({ where: { id: percentageDiscount.id } });
      await prisma.tax.deleteMany({ where: { id: tax.id } });
      await prisma.employee.deleteMany({ where: { id: employeeId } });
      if (createdRole) await prisma.role.deleteMany({ where: { id: roleId } });
    }
  });

  it("rolls back failed invoice generation and serializes competing payments", async () => {
    const { actor, employeeId, roleId, createdRole } = await makeActor("CASHIER");
    const failedFixture = await createOrderFixture(actor);
    const firstTax = await prisma.tax.create({
      data: { name: unique(), rate: "5.00", isActive: true },
    });
    const secondTax = await prisma.tax.create({
      data: { name: unique(), rate: "10.00", isActive: true },
    });
    let paymentFixture: Awaited<ReturnType<typeof createOrderFixture>> | undefined;

    try {
      await expect(
        billingService.createInvoice(actor, { orderId: failedFixture.orderId }),
      ).rejects.toThrow("Multiple active tax records");
      expect(await prisma.invoice.count({ where: { orderId: failedFixture.orderId } }))
        .toBe(0);

      await prisma.tax.deleteMany({ where: { id: { in: [firstTax.id, secondTax.id] } } });
      paymentFixture = await createOrderFixture(actor);
      const invoice = await billingService.createInvoice(actor, {
        orderId: paymentFixture.orderId,
      });

      const outcomes = await Promise.allSettled([
        billingService.recordPayment(actor, invoice.id, {
          amount: "15.00",
          method: "CASH",
          idempotencyKey: unique(),
        }),
        billingService.recordPayment(actor, invoice.id, {
          amount: "15.00",
          method: "CARD",
          idempotencyKey: unique(),
        }),
      ]);
      expect(outcomes.filter(({ status }) => status === "fulfilled")).toHaveLength(1);
      expect(outcomes.filter(({ status }) => status === "rejected")).toHaveLength(1);

      const finalInvoice = await prisma.invoice.findUniqueOrThrow({
        where: { id: invoice.id },
      });
      expect(finalInvoice.status).toBe("PARTIALLY_PAID");
      expect(finalInvoice.amountPaid.toFixed(2)).toBe("15.00");
      expect(finalInvoice.amountDue.toFixed(2)).toBe("10.00");
      expect(await prisma.payment.count({ where: { invoiceId: invoice.id } })).toBe(1);
    } finally {
      if (paymentFixture) await cleanupOrderFixture(paymentFixture);
      await cleanupOrderFixture(failedFixture);
      await prisma.tax.deleteMany({ where: { id: { in: [firstTax.id, secondTax.id] } } });
      await prisma.employee.deleteMany({ where: { id: employeeId } });
      if (createdRole) await prisma.role.deleteMany({ where: { id: roleId } });
    }
  });

  it("rejects incorrect CA, hostname identity and plaintext adapter connections", async () => {
    const wrongCa = process.env.COMPAT_WRONG_CA;
    expect(wrongCa).toContain("-----BEGIN CERTIFICATE-----");

    const wrongCaDriverError = await connectorFailure(
      compatTlsOptions(wrongCa!),
    );
    expect(wrongCaDriverError).toMatch(/CERT|VERIFY|SELF_SIGNED/i);
    expect(wrongCaDriverError).not.toMatch(/ALTNAME|ECONNREFUSED|ENOTFOUND/i);

    const mismatchDriverError = await connectorFailure(
      compatTlsOptions(process.env.DB_SSL_CA!, "localhost"),
    );
    expect(mismatchDriverError).toMatch(
      /ALTNAME|Hostname\/IP does not match|not cert's CN/i,
    );
    expect(mismatchDriverError).not.toMatch(/ECONNREFUSED|ENOTFOUND|Access denied/i);

    const plaintextDriverError = await connectorFailure(false, true);
    expect(plaintextDriverError).toMatch(
      /secure transport|Access denied|ER_ACCESS_DENIED_ERROR/i,
    );
    expect(plaintextDriverError).not.toMatch(/ECONNREFUSED|ENOTFOUND|ETIMEDOUT/i);

    const wrongCaClient = new PrismaClient({
      adapter: new PrismaMariaDb({
        ...connectionConfig(),
        ssl: compatTlsOptions(wrongCa!),
      }),
    });
    const wrongCaError = await attemptConnect(wrongCaClient);
    expect(wrongCaError).toMatch(
      /pool timeout|pool failed to retrieve a connection from pool|certificate|TLS/i,
    );

    const mismatchSsl = compatTlsOptions(
      process.env.DB_SSL_CA!,
      "localhost",
    );
    const mismatchClient = new PrismaClient({
      adapter: new PrismaMariaDb({
        ...connectionConfig(),
        ssl: mismatchSsl,
      }),
    });
    const mismatchError = await attemptConnect(mismatchClient);
    expect(mismatchError).toMatch(
      /pool timeout|pool failed to retrieve a connection from pool|certificate|TLS/i,
    );

    const plaintextClient = new PrismaClient({
      adapter: new PrismaMariaDb({
        ...connectionConfig(),
        ssl: false,
        allowPublicKeyRetrieval: true,
      }),
    });
    const plaintextError = await attemptConnect(plaintextClient);
    expect(plaintextError).toMatch(
      /pool timeout|pool failed to retrieve a connection from pool|secure transport|Access denied/i,
    );
  });

  it("fails closed in production when the application CA is missing", () => {
    const child = spawnSync(
      process.execPath,
      ["--import", "tsx", "--eval", 'import("./src/config/prisma.ts")'],
      {
        cwd: process.cwd(),
        env: { ...process.env, NODE_ENV: "production", DB_SSL_CA: "" },
        encoding: "utf8",
        timeout: 30000,
      },
    );

    expect(child.status).not.toBe(0);
    expect(`${child.stdout ?? ""}\n${child.stderr ?? ""}`).toContain(
      "DB_SSL_CA is required in production",
    );
  });
});
