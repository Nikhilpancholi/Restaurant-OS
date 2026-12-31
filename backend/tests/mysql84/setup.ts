import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { basename, isAbsolute, join } from "node:path";
import { afterAll, expect, vi } from "vitest";

vi.mock("dotenv", () => ({ default: { config: () => ({}) } }));

assert.equal(process.platform, "win32");
const local = process.env.LOCALAPPDATA;
assert(local && isAbsolute(local), "A local Windows lab is required");
const lab = join(local, "ros-e1-8413");
// Require an independent operator pin. Never infer authorization from lab.json.
const uuid = process.env.ROS_E2_DISPOSABLE_UUID;
assert(uuid && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(uuid),
  "Set ROS_E2_DISPOSABLE_UUID to the verified disposable server UUID");
assert(!process.env.DATABASE_URL && !process.env.SHADOW_DATABASE_URL && !process.env.DB_HOST);
assert(!global.prisma);
execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-File", join(lab, "Verify-Lab.ps1")],
  { windowsHide: true, stdio: "ignore" });

const read = (name: string) => readFileSync(join(lab, name), "utf8");
const meta = JSON.parse(read("lab.json"));
assert(meta.uuid === uuid && meta.host === "127.0.0.1" && meta.port === 34851);
assert(meta.database === "rose1test" && meta.app.user === "e1app" && /^[a-f0-9]{64}$/.test(meta.app.secret));
// The original suites reset entire tables. Never give those files the evidence
// schema's credentials, even if a test filter or suite selector is incorrect.
const legacy = process.env.ROS_E2_SUITE === "legacy";
const file = basename(expect.getState().testPath ?? "");
if (legacy) {
  assert(/^(billing|order|kitchen|inventory)\.integration\.test\.ts$/.test(file));
  assert.equal(process.env.ROS_E33_RESET_SCHEMA, "rose33reset");
} else {
  assert.equal(process.env.ROS_E2_SUITE, "combined");
  assert.equal(file, "combined.mysql84.ts");
}
const database = legacy ? "rose33reset" : "rose1test";
const user = legacy ? "e33app" : "e1app";
const account = legacy ? JSON.parse(read("e33.json")) : meta.app;
if (legacy) assert(account.uuid === uuid && account.database === database);
assert(account.user === user && /^[a-f0-9]{64}$/.test(account.secret));
const ca = read("ca.pem");
assert.equal(createHash("sha256").update(ca).digest("hex").toUpperCase(), meta.caHash);
Object.assign(process.env, {
  NODE_ENV: "test", DB_HOST: "127.0.0.1", DB_PORT: "34851", DB_NAME: database,
  DB_USER: user, DB_PASSWORD: account.secret, DB_SSL_CA: ca,
  DATABASE_URL: `mysql://${user}:${account.secret}@127.0.0.1:34851/${database}?sslaccept=strict&sslcert=` + encodeURIComponent(join(lab, "ca.pem")),
  JWT_ACCESS_SECRET: randomBytes(32).toString("hex"), JWT_REFRESH_SECRET: randomBytes(32).toString("hex"),
  JWT_ACCESS_EXPIRES_IN: "15m", JWT_REFRESH_EXPIRES_IN: "1d", BCRYPT_SALT_ROUNDS: "8",
  BILLING_INVOICE_REISSUE_ENABLED: "true",
});

// Verify the actual application adapter before importing any test hooks, including cleanup.
const { prisma } = await import("../../src/config/prisma");
afterAll(async () => { await prisma.$disconnect(); });
await prisma.$transaction(async tx => {
  const [id] = await tx.$queryRaw<Record<string, string>[]>`
    SELECT @@server_uuid AS uuid, @@version AS version, @@datadir AS dir, @@port AS port,
      DATABASE() AS dbName, CURRENT_USER() AS account, @@require_secure_transport AS secure`;
  assert(id.uuid === uuid && id.version === "8.4.13" && id.dir === join(lab, "data") + "\\");
  assert(id.dbName === database && id.account === user + "@127.0.0.1" && Number(id.port) === 34851 && Number(id.secure) === 1);
  const [tls] = await tx.$queryRaw<{Value: string}[]>`SHOW SESSION STATUS LIKE 'Ssl_cipher'`;
  assert(tls.Value);
  const history = await tx.$queryRaw<{name: string; checksum: string}[]>`
    SELECT migration_name AS name, checksum FROM _prisma_migrations
    WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL ORDER BY migration_name`;
  assert.deepEqual(history.map(m => m.name), ["20261217202801_clean_baseline", "20261231010000_invoice_recovery_foundation"]);
  for (const m of history) {
    const sql = readFileSync(join("prisma", "migrations", m.name, "migration.sql"));
    assert.equal(createHash("sha256").update(sql).digest("hex"), m.checksum);
  }
  if (legacy) {
    const grants = await tx.$queryRaw<Record<string, string>[]>`SHOW GRANTS`;
    assert.deepEqual(grants.flatMap(Object.values).sort(), [
      "GRANT SELECT, INSERT, UPDATE, DELETE ON `rose33reset`.* TO `e33app`@`127.0.0.1`",
      "GRANT USAGE ON *.* TO `e33app`@`127.0.0.1`",
    ]);
    assert.equal(await tx.invoice.count({ where: { replacesInvoiceId: { not: null } } }), 0,
      "Refusing broad resets after invoice recovery fixtures");
  }
});
