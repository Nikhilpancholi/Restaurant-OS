import { checkServerIdentity } from "node:tls";
import type { PeerCertificate } from "node:tls";

export const approvedCompatTarget = {
  host: "127.0.0.1",
  port: 3307,
  database: "restaurant_os_adapter_compat",
  user: "compat_test",
  dataDirectory:
    "D:\\restaurant-os-mysql-lab\\restaurant_os_adapter_compat\\data",
} as const;

export function compatTlsOptions(
  ca: string,
  expectedHost: string = approvedCompatTarget.host,
) {
  return {
    ca,
    rejectUnauthorized: true,
    checkServerIdentity: (
      _hostname: string,
      certificate: PeerCertificate,
    ) => checkServerIdentity(expectedHost, certificate),
  };
}

type CompatEnvironment = {
  NODE_ENV?: string;
  DATABASE_URL?: string;
  DB_HOST?: string;
  DB_PORT?: string | number;
  DB_USER?: string;
  DB_PASSWORD?: string;
  DB_NAME?: string;
  DB_SSL_CA?: string;
  COMPAT_WRONG_CA?: string;
  SHADOW_DATABASE_URL?: string;
};

export function validateCompatEnvironment(
  source: CompatEnvironment = process.env,
) {
  if (source.NODE_ENV !== "test") {
    throw new Error("MariaDB compatibility tests require NODE_ENV=test.");
  }

  if (
    source.DB_HOST !== approvedCompatTarget.host ||
    String(source.DB_PORT) !== String(approvedCompatTarget.port) ||
    source.DB_NAME !== approvedCompatTarget.database ||
    source.DB_USER !== approvedCompatTarget.user ||
    !source.DB_PASSWORD
  ) {
    throw new Error("Runtime database settings do not match the approved target.");
  }

  if (source.SHADOW_DATABASE_URL?.trim()) {
    throw new Error("Shadow databases are not allowed in compatibility tests.");
  }

  const ca = source.DB_SSL_CA?.trim();
  if (
    !ca?.includes("-----BEGIN CERTIFICATE-----") ||
    !ca.includes("-----END CERTIFICATE-----")
  ) {
    throw new Error("A PEM DB_SSL_CA is required for compatibility tests.");
  }
  const wrongCa = source.COMPAT_WRONG_CA?.trim();
  if (
    !wrongCa?.includes("-----BEGIN CERTIFICATE-----") ||
    !wrongCa.includes("-----END CERTIFICATE-----") ||
    wrongCa === ca
  ) {
    throw new Error("A distinct untrusted PEM COMPAT_WRONG_CA is required.");
  }

  let databaseUrl: URL;
  try {
    databaseUrl = new URL(source.DATABASE_URL ?? "");
  } catch {
    throw new Error("DATABASE_URL is not a valid MySQL URL.");
  }

  let urlUser: string;
  let urlPassword: string;
  let urlDatabase: string;
  try {
    urlUser = decodeURIComponent(databaseUrl.username);
    urlPassword = decodeURIComponent(databaseUrl.password);
    urlDatabase = decodeURIComponent(databaseUrl.pathname.replace(/^\/+/, ""));
  } catch {
    throw new Error("DATABASE_URL contains invalid encoded credentials or database.");
  }

  if (
    databaseUrl.protocol !== "mysql:" ||
    databaseUrl.hostname !== approvedCompatTarget.host ||
    databaseUrl.port !== String(approvedCompatTarget.port) ||
    urlDatabase !== approvedCompatTarget.database ||
    urlUser !== approvedCompatTarget.user ||
    urlPassword !== source.DB_PASSWORD ||
    databaseUrl.search ||
    databaseUrl.hash
  ) {
    throw new Error("DATABASE_URL does not match the approved compatibility target.");
  }

  return approvedCompatTarget;
}

type CompatIdentity = {
  serverVersion: string;
  databaseName: string | null;
  port: number | bigint | string;
  dataDirectory: string;
  secureTransport: number | bigint | string;
  currentUser: string;
};

function normalizedPath(value: string) {
  return value.replace(/[\\/]+$/, "").replace(/\\/g, "/").toLowerCase();
}

export function assertCompatDatabaseIdentity(identity: CompatIdentity) {
  if (
    !identity.serverVersion.startsWith("8.0.32") ||
    identity.databaseName !== approvedCompatTarget.database ||
    Number(identity.port) !== approvedCompatTarget.port ||
    normalizedPath(identity.dataDirectory) !==
      normalizedPath(approvedCompatTarget.dataDirectory) ||
    Number(identity.secureTransport) !== 1 ||
    identity.currentUser.split("@", 1)[0] !== approvedCompatTarget.user
  ) {
    throw new Error(
      "Connected MySQL identity does not match the approved isolated instance.",
    );
  }
}
