import { beforeEach, describe, expect, it, vi } from "vitest";

const adapterMocks = vi.hoisted(() => ({
  options: undefined as unknown,
}));

vi.mock("dotenv", () => ({
  default: { config: () => ({}) },
}));

vi.mock("@prisma/adapter-mariadb", () => ({
  PrismaMariaDb: class {
    constructor(options: unknown) {
      adapterMocks.options = options;
    }
  },
}));

vi.mock("../../src/generated/prisma/client", () => ({
  PrismaClient: class {},
}));

describe("production database TLS configuration", () => {
  beforeEach(() => {
    vi.resetModules();
    adapterMocks.options = undefined;
    process.env.NODE_ENV = "production";
    process.env.DB_SSL_CA = "test-only-ca-certificate";
  });

  it("passes the configured CA with certificate verification enabled", async () => {
    await import("../../src/config/prisma");

    expect(adapterMocks.options).toMatchObject({
      allowPublicKeyRetrieval: false,
      ssl: {
        ca: "test-only-ca-certificate",
        rejectUnauthorized: true,
      },
    });
  });

  it("fails closed in production when the trusted CA is missing", async () => {
    process.env.DB_SSL_CA = "";

    await expect(import("../../src/config/prisma")).rejects.toThrow(
      "DB_SSL_CA is required in production",
    );
    expect(adapterMocks.options).toBeUndefined();
  });

  it("preserves local development without enabling implicit TLS", async () => {
    process.env.NODE_ENV = "development";
    process.env.DB_SSL_CA = "";

    await import("../../src/config/prisma");

    expect(adapterMocks.options).toMatchObject({
      allowPublicKeyRetrieval: true,
    });
    expect(adapterMocks.options).not.toHaveProperty("ssl");
  });
});
