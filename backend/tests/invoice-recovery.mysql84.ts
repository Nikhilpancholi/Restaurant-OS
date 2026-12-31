/** Standalone synthetic checks for the dedicated Windows A.3.3 lab. No dotenv or app imports. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createHash, randomUUID } from "node:crypto";
import { join } from "node:path";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient, Prisma } from "../src/generated/prisma/client";

const lab = join(process.env.LOCALAPPDATA!, "Temp", "ros-a33-8413");
const database = process.argv[2];
assert(database === "rosa33clean" || database === "rosa33next");
const user = database.slice(3);
const port = 34843;
const uuid = process.env.ROS_A33_DISPOSABLE_UUID;
assert(uuid && /^[a-f0-9-]{36}$/.test(uuid));
assert(!process.env.DATABASE_URL && !process.env.SHADOW_DATABASE_URL && !process.env.DB_HOST);
const read = (file: string) => readFileSync(join(lab, file), "utf8");
const server = join(lab, "mysql-8.4.13.1-winx64", "bin", "mysqld.exe");
const pid = Number(read("mysql.pid"));
assert(Number.isSafeInteger(pid) && pid > 0);
const metadata = JSON.parse(execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", `
  $ErrorActionPreference = 'Stop'
  $p = Get-CimInstance Win32_Process -Filter "ProcessId=${pid}"
  $s = @(Get-NetTCPConnection -State Listen | Where-Object {
    $_.OwningProcess -eq ${pid} -or $_.LocalPort -eq ${port}
  } | Select-Object LocalAddress,LocalPort,OwningProcess)
  [pscustomobject]@{exe=$p.ExecutablePath;flags=$p.CommandLine;listeners=$s} | ConvertTo-Json -Compress -Depth 4
`], { encoding: "utf8", windowsHide: true }));
assert.equal(metadata.exe, server);
assert.equal(createHash("sha256").update(readFileSync(server)).digest("hex"),
  "fa13136ee4c0f48e79c15a71f07038e05c3c7e134487f8b83c93473c5900aead");
assert(metadata.flags.includes("--defaults-file=" + join(lab, "my.ini")));
assert.deepEqual(metadata.listeners, [{ LocalAddress: "127.0.0.1", LocalPort: port, OwningProcess: pid }]);
const account = JSON.parse(read("lab.json"))[database];
assert.equal(account.user, user);
assert(/^[a-f0-9]{52}$/.test(account.secret));
const db = new PrismaClient({ adapter: new PrismaMariaDb({
  host: "127.0.0.1", port, database, user, password: account.secret,
  ssl: { ca: read("server-cert.pem"), rejectUnauthorized: true },
  allowPublicKeyRetrieval: false, connectionLimit: 5,
}) });

async function verifyIdentity() {
  const [id] = await db.$queryRaw<Array<Record<string, string>>>`
    SELECT @@server_uuid AS uuid, @@version AS version, @@datadir AS dir,
      CAST(@@port AS CHAR) AS port, CAST(@@require_secure_transport AS CHAR) AS secure,
      DATABASE() AS dbName, CURRENT_USER() AS account`;
  assert.equal(id.uuid, uuid);
  assert.equal(id.version, "8.4.13");
  assert.equal(id.dir, join(lab, "data") + "\\");
  assert.equal(id.port, String(port));
  assert.equal(id.secure, "1");
  assert.equal(id.dbName, database);
  assert.equal(id.account, user + "@127.0.0.1");
  const [tls] = await db.$queryRaw<Array<{ Value: string }>>`SHOW SESSION STATUS LIKE 'Ssl_cipher'`;
  assert(tls.Value);
  const grants = (await db.$queryRaw<Array<Record<string, string>>>`SHOW GRANTS`).flatMap(Object.values);
  assert.equal(grants.length, 2);
  assert(grants.some(g => g.startsWith("GRANT USAGE ON *.* TO ")));
  assert(grants.includes("GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, DROP, REFERENCES, INDEX, ALTER ON `" +
    database + "`.* TO `" + user + "`@`127.0.0.1`"));
  const history = await db.$queryRaw<Array<{ name: string; ok: number | bigint }>>`
    SELECT migration_name AS name,
      (finished_at IS NOT NULL AND rolled_back_at IS NULL AND COALESCE(logs,'') = '') AS ok
    FROM _prisma_migrations ORDER BY migration_name`;
  assert(history.every(m => Number(m.ok) === 1));
  assert.deepEqual(history.map(m => m.name), ["20261217202801_clean_baseline",
    "20261231010000_invoice_recovery_foundation",
    ...(database === "rosa33next" ? ["20261231020000_lab_only"] : [])]);
  const [table] = await db.$queryRaw<Array<{ "Create Table": string }>>`SHOW CREATE TABLE invoice`;
  const ddl = table["Create Table"];
  assert.match(ddl, /nonVoidOrderId.*GENERATED ALWAYS AS .*status.*'VOID'.*NULL.*orderId.*VIRTUAL/i);
  for (const key of ["nonVoidOrderId", "replacesInvoiceId", "invoiceNumber"]) {
    assert(ddl.includes("UNIQUE KEY `invoice_" + key + "_key` (`" + key + "`)"));
  }
  assert(!ddl.includes("invoice_orderId_key"));
  assert(ddl.includes("invoice_orderId_fkey") && ddl.includes("invoice_replacesInvoiceId_fkey"));
  assert.equal(Prisma.prismaVersion.client, "6.19.3");
  console.log("Verified", database, id.version, tls.Value, Prisma.prismaVersion.client);
}

async function conflict(label: string, attempt: Promise<unknown>, code = "P2002") {
  await assert.rejects(attempt, (err: Prisma.PrismaClientKnownRequestError) => {
    assert.equal(err.code, code);
    console.log(label, err.code, JSON.stringify(err.meta));
    return true;
  });
}

async function run() {
  await verifyIdentity();
  const tag = randomUUID();
  const staff = await db.employee.create({ data: {
    role: { create: { name: tag } }, name: "Synthetic", email: tag + "@example.invalid", password: "disabled",
    isActive: false,
  } });
  const order = () => db.order.create({ data: {
    employeeId: staff.id, orderType: "TAKEAWAY", status: "COMPLETED", totalAmount: "10",
  } });
  const a = await order();
  const b = await order();
  const invoice = (orderId: string, status: Prisma.InvoiceUncheckedCreateInput["status"],
    replacesInvoiceId?: string, invoiceNumber: string = randomUUID()) =>
    db.invoice.create({ data: { orderId, status, replacesInvoiceId, invoiceNumber,
      subtotal: "10", totalAmount: "10", amountDue: "10", createdById: staff.id } });
  const original = await invoice(a.id, "OPEN");
  assert(!("nonVoidOrderId" in original));
  for (const status of ["OPEN", "PARTIALLY_PAID", "PAID"] as const) {
    await conflict("duplicate " + status, invoice(a.id, status));
  }
  await conflict("number", invoice(b.id, "OPEN", undefined, original.invoiceNumber));
  await conflict("missing predecessor", invoice(b.id, "OPEN", "missing-" + tag), "P2003");
  await db.invoice.update({ where: { id: original.id }, data: { status: "VOID" } });
  const second = await invoice(a.id, "VOID", original.id);
  await conflict("branch", invoice(a.id, "VOID", original.id));
  const race = await Promise.allSettled([invoice(a.id, "OPEN", second.id), invoice(a.id, "OPEN", second.id)]);
  const winners = race.filter(r => r.status === "fulfilled");
  assert.equal(winners.length, 1);
  assert.equal(race.find(r => r.status === "rejected")?.reason.code, "P2002");
  const winner = winners[0].value;
  await db.invoice.update({ where: { id: winner.id }, data: { status: "PAID" } });
  await conflict("settled", invoice(a.id, "OPEN"));
  const renamed = await db.order.update({ where: { id: a.id }, data: { id: tag } });
  const rows = await db.$queryRaw<Array<{ id: string; nonVoidOrderId: string | null }>>`
    SELECT id, nonVoidOrderId FROM invoice WHERE orderId = ${renamed.id}`;
  assert.equal(rows.length, 3);
  for (const row of rows) assert.equal(row.nonVoidOrderId, row.id === winner.id ? renamed.id : null);
  await conflict("cascaded key", invoice(renamed.id, "OPEN"));
  const attempts = await Promise.allSettled([invoice(b.id, "OPEN"), invoice(b.id, "OPEN")]);
  assert.equal(attempts.filter(r => r.status === "fulfilled").length, 1);
  assert.equal(attempts.find(r => r.status === "rejected")?.reason.code, "P2002");
  console.log("PASS: virtual key, history, lineage, order cascade, concurrent inserts");
}

run().catch(error => {
  console.error(error.code, error.message.replaceAll(account.secret, "[redacted]").slice(-600));
  process.exitCode = 1;
}).finally(() => db.$disconnect());
