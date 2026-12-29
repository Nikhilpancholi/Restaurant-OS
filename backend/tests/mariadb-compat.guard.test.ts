import { describe, expect, it } from "vitest";

import {
  approvedCompatTarget,
  assertCompatDatabaseIdentity,
  validateCompatEnvironment,
} from "./mariadb-compat.guard";

const testPassword = "disposable-test-only%#";
const trustedCa = "-----BEGIN CERTIFICATE-----\ntrusted\n-----END CERTIFICATE-----";
const untrustedCa = "-----BEGIN CERTIFICATE-----\nuntrusted\n-----END CERTIFICATE-----";

function validEnvironment() {
  const databaseUrl = new URL(
    `mysql://${encodeURIComponent(approvedCompatTarget.user)}:${encodeURIComponent(testPassword)}@${approvedCompatTarget.host}:${approvedCompatTarget.port}/${approvedCompatTarget.database}`,
  );
  return {
    NODE_ENV: "test",
    DATABASE_URL: databaseUrl.toString(),
    DB_HOST: approvedCompatTarget.host,
    DB_PORT: String(approvedCompatTarget.port),
    DB_USER: approvedCompatTarget.user,
    DB_PASSWORD: testPassword,
    DB_NAME: approvedCompatTarget.database,
    DB_SSL_CA: trustedCa,
    COMPAT_WRONG_CA: untrustedCa,
  };
}

describe("MariaDB compatibility fail-closed target guard", () => {
  it("accepts only the approved isolated target and matching URL/runtime credentials", () => {
    expect(validateCompatEnvironment(validEnvironment())).toEqual(approvedCompatTarget);
    expect(
      validateCompatEnvironment({
        ...validEnvironment(),
        SHADOW_DATABASE_URL: " ",
      }),
    ).toEqual(approvedCompatTarget);
  });

  it.each([
    ["missing password", { DB_PASSWORD: "" }],
    ["development port", { DB_PORT: "3306" }],
    ["alternate host", { DB_HOST: "localhost" }],
    ["alternate database", { DB_NAME: "restaurant_os" }],
    ["alternate account", { DB_USER: "root" }],
    ["URL host mismatch", { DATABASE_URL: "mysql://compat_test:test@localhost:3307/restaurant_os_adapter_compat" }],
    ["URL port mismatch", { DATABASE_URL: "mysql://compat_test:test@127.0.0.1:3306/restaurant_os_adapter_compat" }],
    ["URL user mismatch", { DATABASE_URL: "mysql://root:test@127.0.0.1:3307/restaurant_os_adapter_compat" }],
    ["URL database mismatch", { DATABASE_URL: "mysql://compat_test:test@127.0.0.1:3307/restaurant_os" }],
    ["URL credential mismatch", { DATABASE_URL: "mysql://compat_test:other@127.0.0.1:3307/restaurant_os_adapter_compat" }],
    ["shadow database", { SHADOW_DATABASE_URL: "mysql://127.0.0.1:3307/other" }],
    ["missing trusted CA", { DB_SSL_CA: "" }],
    ["missing distinct negative-test CA", { COMPAT_WRONG_CA: trustedCa }],
    ["production mode", { NODE_ENV: "production" }],
  ] as const)("rejects %s before any database connection", (_label, change) => {
    expect(() =>
      validateCompatEnvironment({ ...validEnvironment(), ...change }),
    ).toThrow();
  });

  it("rejects a connected server with any identity mismatch", () => {
    const identity = {
      databaseName: approvedCompatTarget.database,
      serverVersion: "8.0.32",
      port: approvedCompatTarget.port,
      dataDirectory: approvedCompatTarget.dataDirectory,
      secureTransport: 1,
      currentUser: "compat_test@127.0.0.1",
    };

    expect(() => assertCompatDatabaseIdentity(identity)).not.toThrow();
    expect(() =>
      assertCompatDatabaseIdentity({ ...identity, port: 3306 }),
    ).toThrow();
    expect(() =>
      assertCompatDatabaseIdentity({ ...identity, serverVersion: "8.0.33" }),
    ).toThrow();
    expect(() =>
      assertCompatDatabaseIdentity({
        ...identity,
        dataDirectory: "C:\\existing-mysql\\data",
      }),
    ).toThrow();
    expect(() =>
      assertCompatDatabaseIdentity({ ...identity, secureTransport: 0 }),
    ).toThrow();
  });
});
