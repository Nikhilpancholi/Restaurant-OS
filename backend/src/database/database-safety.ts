import { URL } from "node:url";

export type DisposableTargetKind = "integration" | "rehearsal";

export type DatabaseSafetyEnvironment = {
  NODE_ENV?: string;
  DATABASE_URL?: string;
  DB_HOST?: string;
  DB_PORT?: string | number;
  DB_USER?: string;
  DB_PASSWORD?: string;
  DB_NAME?: string;
  DB_SSL_CA?: string;
  SHADOW_DATABASE_URL?: string;
  INTEGRATION_TEST_AUTHORIZATION?: string;
  REHEARSAL_AUTHORIZATION?: string;
};

export const LAB_DIR =
  "D:\\restaurant-os-mysql-lab\\restaurant_os_adapter_compat";
export const LAB_DATA_DIR = `${LAB_DIR}\\data`;
export const LAB_CONFIG_PATH = `${LAB_DIR}\\my.ini`;
export const LAB_PID_PATH = `${LAB_DIR}\\run\\mysqld.pid`;
export const LAB_CA_PATH = `${LAB_DIR}\\tls\\ca.pem`;

export const DISPOSABLE_TARGETS = {
  integration: {
    host: "127.0.0.1",
    port: 3307,
    database: "restaurant_os_integration_test",
    authorization: "INTEGRATION_TEST_AUTHORIZATION",
  },
  rehearsal: {
    host: "127.0.0.1",
    port: 3307,
    database: "restaurant_os_init_rehearsal",
    authorization: "REHEARSAL_AUTHORIZATION",
  },
} as const;

const PRIVILEGED_ACCOUNTS = new Set([
  "root",
  "admin",
  "administrator",
  "sa",
  "mysql.sys",
  "mysql.session",
  "mysql.infoschema",
]);

const normalizePath = (value: string) =>
  value
    .replace(/\\/g, "/")
    .replace(/\/+/g, "/")
    .replace(/\/+$/, "")
    .toLowerCase();

export class DatabaseSafetyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DatabaseSafetyError";
  }
}

const requireValue = (value: string | undefined, name: string) => {
  if (!value?.trim()) {
    throw new DatabaseSafetyError(`${name} is required`);
  }
  return value.trim();
};

export const validateDatabaseSafetyEnvironment = (
  source: DatabaseSafetyEnvironment,
  kind: DisposableTargetKind,
) => {
  const target = DISPOSABLE_TARGETS[kind];
  const authorizationName =
    target.authorization as "INTEGRATION_TEST_AUTHORIZATION" |
    "REHEARSAL_AUTHORIZATION";

  if (source[authorizationName] !== "1") {
    throw new DatabaseSafetyError(
      `${authorizationName}=1 is required for this disposable ${kind} target`,
    );
  }
  if (source.NODE_ENV !== "test") {
    throw new DatabaseSafetyError(
      "Database safety requires NODE_ENV=test",
    );
  }
  if (source.SHADOW_DATABASE_URL?.trim()) {
    throw new DatabaseSafetyError(
      "SHADOW_DATABASE_URL is not allowed for disposable database safety",
    );
  }

  const databaseUrl = requireValue(source.DATABASE_URL, "DATABASE_URL");
  const host = requireValue(source.DB_HOST, "DB_HOST");
  const port = String(requireValue(String(source.DB_PORT ?? ""), "DB_PORT"));
  const user = requireValue(source.DB_USER, "DB_USER");
  const password = requireValue(source.DB_PASSWORD, "DB_PASSWORD");
  const database = requireValue(source.DB_NAME, "DB_NAME");
  const ca = requireValue(source.DB_SSL_CA, "DB_SSL_CA");

  if (PRIVILEGED_ACCOUNTS.has(user.toLowerCase())) {
    throw new DatabaseSafetyError(
      "Privileged or administrative database accounts are not allowed",
    );
  }
  if (host !== target.host) {
    throw new DatabaseSafetyError(
      `DB_HOST must be exactly ${target.host}`,
    );
  }
  if (port !== String(target.port)) {
    throw new DatabaseSafetyError(
      `DB_PORT must be exactly ${target.port}`,
    );
  }
  if (database !== target.database) {
    throw new DatabaseSafetyError(
      `DB_NAME must be exactly ${target.database}`,
    );
  }
  if (!ca.includes("-----BEGIN CERTIFICATE-----")) {
    throw new DatabaseSafetyError(
      "DB_SSL_CA must contain a trusted PEM certificate",
    );
  }

  let url: URL;
  try {
    url = new URL(databaseUrl);
  } catch {
    throw new DatabaseSafetyError("DATABASE_URL is malformed");
  }

  let urlUser: string;
  let urlPassword: string;
  let urlDatabase: string;
  try {
    urlUser = decodeURIComponent(url.username);
    urlPassword = decodeURIComponent(url.password);
    urlDatabase = decodeURIComponent(url.pathname.replace(/^\/+/, ""));
  } catch {
    throw new DatabaseSafetyError(
      "DATABASE_URL contains malformed encoded credentials or database",
    );
  }

  if (
    url.protocol !== "mysql:" ||
    url.hostname !== target.host ||
    url.port !== String(target.port) ||
    urlUser !== user ||
    urlPassword !== password ||
    urlDatabase !== target.database ||
    url.searchParams.get("sslaccept") !== "strict" ||
    !url.searchParams.get("sslcert")
  ) {
    throw new DatabaseSafetyError(
      "DATABASE_URL does not exactly match the approved target and strict TLS settings",
    );
  }

  const sslCert = url.searchParams.get("sslcert")?.trim();
  if (
    !sslCert ||
    normalizePath(decodeURIComponent(sslCert)) !== normalizePath(LAB_CA_PATH)
  ) {
    throw new DatabaseSafetyError(
      "DATABASE_URL sslcert must reference the approved lab public CA",
    );
  }

  return {
    host,
    port: target.port,
    database,
    user,
  };
};

export type LabProcessMetadata = {
  pid: number;
  pidFileValue: number;
  executablePath: string;
  commandLine: string;
  configPath: string;
  config: {
    datadir: string;
    bindAddress: string;
    port: number;
    mysqlx: number;
    requireSecureTransport: boolean;
  };
  listeners: Array<{
    localAddress: string;
    localPort: number;
    owningProcess: number;
  }>;
};

export type DatabaseIdentityMetadata = {
  serverVersion: string;
  databaseName: string | null;
  port: number;
  datadir: string;
  requireSecureTransport: number;
  currentUser: string;
  sslCipher: string | null;
  grants: string[];
};

export const validateLabProcessIdentity = (
  metadata: LabProcessMetadata,
) => {
  const expectedExecutable =
    "C:\\Program Files\\MySQL\\MySQL Server 8.0\\bin\\mysqld.exe";

  if (
    metadata.pid !== metadata.pidFileValue ||
    normalizePath(metadata.executablePath) !== normalizePath(expectedExecutable)
  ) {
    throw new DatabaseSafetyError(
      "Disposable MySQL PID or executable identity mismatch",
    );
  }
  if (
    normalizePath(metadata.configPath) !== normalizePath(LAB_CONFIG_PATH) ||
    !metadata.commandLine.toLowerCase().includes(
      `--defaults-file=${LAB_CONFIG_PATH}`.toLowerCase(),
    )
  ) {
    throw new DatabaseSafetyError(
      "Disposable MySQL configuration identity mismatch",
    );
  }
  if (
    normalizePath(metadata.config.datadir) !== normalizePath(LAB_DATA_DIR) ||
    metadata.config.bindAddress !== "127.0.0.1" ||
    metadata.config.port !== 3307 ||
    metadata.config.mysqlx !== 0 ||
    metadata.config.requireSecureTransport !== true
  ) {
    throw new DatabaseSafetyError(
      "Disposable MySQL configuration does not match isolated safety requirements",
    );
  }

  const ownedListeners = metadata.listeners.filter(
    (listener) => listener.owningProcess === metadata.pid,
  );
  if (
    metadata.listeners.length !== 1 ||
    ownedListeners.length !== 1 ||
    ownedListeners[0].localAddress !== "127.0.0.1" ||
    ownedListeners[0].localPort !== 3307
  ) {
    throw new DatabaseSafetyError(
      "Disposable MySQL listener is not exactly loopback-only on port 3307",
    );
  }
};

const privilegedGrantPatterns =
  /\b(Super|File|Process|Reload|Shutdown|Grant Option|Create User|All Privileges)\b/i;

export const validateDatabaseIdentity = (
  identity: DatabaseIdentityMetadata,
  kind: DisposableTargetKind,
  expectedUser: string,
) => {
  const target = DISPOSABLE_TARGETS[kind];

  if (
    !identity.serverVersion.startsWith("8.0.32") ||
    identity.databaseName !== target.database ||
    identity.port !== target.port ||
    normalizePath(identity.datadir) !== normalizePath(LAB_DATA_DIR) ||
    identity.requireSecureTransport !== 1
  ) {
    throw new DatabaseSafetyError(
      "Connected database identity does not match the approved disposable instance",
    );
  }
  if (!identity.sslCipher?.trim()) {
    throw new DatabaseSafetyError(
      "Database connection did not negotiate TLS",
    );
  }
  if (
    identity.currentUser.split("@", 1)[0].toLowerCase() !==
    expectedUser.toLowerCase()
  ) {
    throw new DatabaseSafetyError(
      "Connected database account identity mismatch",
    );
  }
  if (identity.grants.length === 0) {
    throw new DatabaseSafetyError(
      "No schema-scoped account grants were provided",
    );
  }

  for (const grant of identity.grants) {
    if (
      /\bON\s+\*\.\*/i.test(grant) &&
      !/^GRANT\s+USAGE\s+ON\s+\*\.\*/i.test(grant)
    ) {
      throw new DatabaseSafetyError(
        "Account has global database privileges",
      );
    }
    if (privilegedGrantPatterns.test(grant)) {
      throw new DatabaseSafetyError(
        "Account has privileged or administrative database grants",
      );
    }
    if (!grant.includes(".*") && !grant.includes(`\`${target.database}\`.*`)) {
      throw new DatabaseSafetyError(
        "Account grant is not restricted to the approved schema",
      );
    }
  }

  const hasSchemaGrant = identity.grants.some((grant) =>
    grant.toLowerCase().includes(`\`${target.database}\`.*`),
  );
  if (!hasSchemaGrant) {
    throw new DatabaseSafetyError(
      "Account does not have a grant scoped to the approved schema",
    );
  }
};

export const assertDestructiveOperationsAllowed = (
  identityVerified: boolean,
  kind: DisposableTargetKind,
) => {
  if (!identityVerified) {
    throw new DatabaseSafetyError(
      `${kind} database identity has not been verified; destructive operations are blocked`,
    );
  }
};
