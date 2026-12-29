import { describe, expect, it } from "vitest";

import {
  assertDestructiveOperationsAllowed,
  DatabaseSafetyError,
  LAB_DATA_DIR,
  validateDatabaseSafetyEnvironment,
  validateDatabaseIdentity,
  validateLabProcessIdentity,
  type DatabaseIdentityMetadata,
  type LabProcessMetadata,
} from "../../src/database/database-safety";

const validIntegrationEnvironment = {
  NODE_ENV: "test",
  DATABASE_URL:
    "mysql://integration_test:placeholder@127.0.0.1:3307/restaurant_os_integration_test?sslaccept=strict&sslcert=D%3A%5Crestaurant-os-mysql-lab%5Crestaurant_os_adapter_compat%5Ctls%5Cca.pem",
  DB_HOST: "127.0.0.1",
  DB_PORT: "3307",
  DB_USER: "integration_test",
  DB_PASSWORD: "placeholder",
  DB_NAME: "restaurant_os_integration_test",
  DB_SSL_CA: "-----BEGIN CERTIFICATE-----\ntest\n-----END CERTIFICATE-----",
  INTEGRATION_TEST_AUTHORIZATION: "1",
};

const validProcess: LabProcessMetadata = {
  pid: 1234,
  pidFileValue: 1234,
  executablePath:
    "C:\\Program Files\\MySQL\\MySQL Server 8.0\\bin\\mysqld.exe",
  commandLine:
    "mysqld.exe --defaults-file=D:\\restaurant-os-mysql-lab\\restaurant_os_adapter_compat\\my.ini",
  configPath:
    "D:\\restaurant-os-mysql-lab\\restaurant_os_adapter_compat\\my.ini",
  config: {
    datadir: LAB_DATA_DIR,
    bindAddress: "127.0.0.1",
    port: 3307,
    mysqlx: 0,
    requireSecureTransport: true,
  },
  listeners: [
    {
      localAddress: "127.0.0.1",
      localPort: 3307,
      owningProcess: 1234,
    },
  ],
};

const validIdentity: DatabaseIdentityMetadata = {
  serverVersion: "8.0.32",
  databaseName: "restaurant_os_integration_test",
  port: 3307,
  datadir: LAB_DATA_DIR,
  requireSecureTransport: 1,
  currentUser: "integration_test@127.0.0.1",
  sslCipher: "TLS_AES_256_GCM_SHA384",
  grants: [
    "GRANT USAGE ON *.* TO 'integration_test'@'127.0.0.1'",
    "GRANT SELECT, INSERT, UPDATE, DELETE ON `restaurant_os_integration_test`.* TO 'integration_test'@'127.0.0.1'",
  ],
};

const expectSafetyFailure = (operation: () => void) => {
  expect(operation).toThrow(DatabaseSafetyError);
};

describe("database target configuration guard", () => {
  it("accepts one valid approved integration configuration", () => {
    expect(
      validateDatabaseSafetyEnvironment(
        validIntegrationEnvironment,
        "integration",
      ).database,
    ).toBe("restaurant_os_integration_test");
  });

  it("rejects missing authorization", () => {
    expectSafetyFailure(() =>
      validateDatabaseSafetyEnvironment(
        { ...validIntegrationEnvironment, INTEGRATION_TEST_AUTHORIZATION: "" },
        "integration",
      ),
    );
  });

  it("rejects missing credentials", () => {
    expectSafetyFailure(() =>
      validateDatabaseSafetyEnvironment(
        { ...validIntegrationEnvironment, DB_PASSWORD: "" },
        "integration",
      ),
    );
  });

  it("rejects root and privileged accounts", () => {
    for (const account of ["root", "admin", "mysql.session"]) {
      expectSafetyFailure(() =>
        validateDatabaseSafetyEnvironment(
          { ...validIntegrationEnvironment, DB_USER: account },
          "integration",
        ),
      );
    }
  });

  it("rejects port 3306", () => {
    expectSafetyFailure(() =>
      validateDatabaseSafetyEnvironment(
        {
          ...validIntegrationEnvironment,
          DB_PORT: "3306",
          DATABASE_URL: validIntegrationEnvironment.DATABASE_URL.replace(
            ":3307/",
            ":3306/",
          ),
        },
        "integration",
      ),
    );
  });

  it("rejects wrong hosts and remote hosts", () => {
    for (const host of ["localhost", "db.example.com"]) {
      expectSafetyFailure(() =>
        validateDatabaseSafetyEnvironment(
          { ...validIntegrationEnvironment, DB_HOST: host },
          "integration",
        ),
      );
    }
  });

  it("rejects compatibility and rehearsal schemas", () => {
    for (const database of [
      "restaurant_os_adapter_compat",
      "restaurant_os_init_rehearsal",
    ]) {
      expectSafetyFailure(() =>
        validateDatabaseSafetyEnvironment(
          {
            ...validIntegrationEnvironment,
            DB_NAME: database,
          },
          "integration",
        ),
      );
    }
  });

  it("rejects rehearsal schema in rehearsal guard crossovers", () => {
    expectSafetyFailure(() =>
      validateDatabaseSafetyEnvironment(
        {
          ...validIntegrationEnvironment,
          REHEARSAL_AUTHORIZATION: "1",
          DB_NAME: "restaurant_os_integration_test",
        },
        "rehearsal",
      ),
    );
  });

  it("rejects URL and runtime mismatches", () => {
    expectSafetyFailure(() =>
      validateDatabaseSafetyEnvironment(
        {
          ...validIntegrationEnvironment,
          DB_PASSWORD: "different-password",
        },
        "integration",
      ),
    );
  });

  it("rejects missing or permissive TLS configuration", () => {
    expectSafetyFailure(() =>
      validateDatabaseSafetyEnvironment(
        { ...validIntegrationEnvironment, DB_SSL_CA: "" },
        "integration",
      ),
    );
    expectSafetyFailure(() =>
      validateDatabaseSafetyEnvironment(
        {
          ...validIntegrationEnvironment,
          DATABASE_URL:
            validIntegrationEnvironment.DATABASE_URL.replace(
              "sslaccept=strict",
              "sslaccept=accept_invalid_certs",
            ),
        },
        "integration",
      ),
    );
  });
});

describe("disposable process and database identity guard", () => {
  it("accepts exact lab process, listener and configuration metadata", () => {
    expect(() => validateLabProcessIdentity(validProcess)).not.toThrow();
  });

  it("rejects wrong PID, executable and configuration", () => {
    expectSafetyFailure(() =>
      validateLabProcessIdentity({
        ...validProcess,
        pid: 9999,
      }),
    );
    expectSafetyFailure(() =>
      validateLabProcessIdentity({
        ...validProcess,
        executablePath: "C:\\Windows\\System32\\cmd.exe",
      }),
    );
  });

  it("rejects wrong data directory and extra listeners", () => {
    expectSafetyFailure(() =>
      validateLabProcessIdentity({
        ...validProcess,
        config: {
          ...validProcess.config,
          datadir: "C:\\ProgramData\\MySQL\\MySQL Server 8.0\\Data",
        },
      }),
    );
    expectSafetyFailure(() =>
      validateLabProcessIdentity({
        ...validProcess,
        listeners: [
          ...validProcess.listeners,
          {
            localAddress: "127.0.0.1",
            localPort: 3307,
            owningProcess: 9999,
          },
        ],
      }),
    );
  });

  it("rejects wrong database identity and missing negotiated TLS", () => {
    expectSafetyFailure(() =>
      validateDatabaseIdentity(
        { ...validIdentity, databaseName: "restaurant_os_test" },
        "integration",
        "integration_test",
      ),
    );
    expectSafetyFailure(() =>
      validateDatabaseIdentity(
        { ...validIdentity, sslCipher: null },
        "integration",
        "integration_test",
      ),
    );
  });

  it("rejects global and privileged account grants", () => {
    expectSafetyFailure(() =>
      validateDatabaseIdentity(
        {
          ...validIdentity,
          grants: [
            "GRANT ALL PRIVILEGES ON *.* TO 'integration_test'@'%'",
          ],
        },
        "integration",
        "integration_test",
      ),
    );
  });
});

describe("destructive operation guard", () => {
  it("blocks cleanup before identity verification", () => {
    expectSafetyFailure(() =>
      assertDestructiveOperationsAllowed(false, "integration"),
    );
  });

  it("allows cleanup only after identity verification", () => {
    expect(() =>
      assertDestructiveOperationsAllowed(true, "integration"),
    ).not.toThrow();
  });
});
