# Invoice recovery database foundation

The authoritative DDL is [the forward migration](../../backend/prisma/migrations/20261231010000_invoice_recovery_foundation/migration.sql).
Keep the clean baseline unchanged. The database enforces one non-VOID invoice per order
and one direct successor per invoice. Reissue authorization, predecessor eligibility,
same-order checks, cycle prevention and audit writes remain service responsibilities.
The approved V1 correction policy retains the original tax rate on reissue and on
later discount edits to the replacement. This migration does not change tax calculations.

## Rehearsal profile

The standalone [adapter probe](../../backend/tests/invoice-recovery.mysql84.ts) uses a
dedicated Windows lab. It requires a freshly provisioned server and credentials.
It does not provision or reset a server. Do not point the ordinary 8.0.32 profiles
at this lab. Keep their server identity and authorization checks in effect.

1. Use a fresh, physically separate directory at
   `%LOCALAPPDATA%/Temp/ros-a33-8413`. Abort if it exists. Use the Oracle-signed
   MySQL 8.4.13.1 Windows ZIP with the executable hash pinned in the probe.
   Run the portable binary with this lab's explicit `--defaults-file` pointing to
   `my.ini`, fresh `data`, `mysql.pid`, loopback only on 34843, mysqlx disabled,
   TLS required, and a lab-only trusted certificate with IP SAN 127.0.0.1
   (`server-cert.pem`). Do not install a service or use default client config.
2. Verify the executable, process flags, unique listener, PID, UUID from the fresh
   data directory, version, secure transport, current user, schema and exact grants
   before fixtures or migrations. Use the private lab-only `lab.json` format
   `{"rosa33clean":{"user":"a33clean","secret":"<52 random hex characters>"}}`
   with separate entries and secrets for `rosa33pop` and `rosa33next`. Accounts
   are restricted to 127.0.0.1, TLS and the single schema with only SELECT, INSERT,
   UPDATE, DELETE, CREATE, DROP, REFERENCES, INDEX and ALTER. Never commit keys.
3. Use the pinned CLI in a temporary working directory without project config or
   dotenv files. Copy the schema and migrations there. Supply only the appropriate
   lab URL with strict TLS and the dedicated CA to each CLI process.
   Deploy both migrations on clean and next. On pop, deploy the baseline alone,
   insert synthetic rows, snapshot all original columns by primary key, then deploy
   the forward migration. Compare every original field and verify derived keys.
4. Compare clean replay to populated upgrade and each to the intended schema with
   Prisma 6 `migrate diff`. Use `db pull --print` with the existing schema and
   generate the client in isolation. Confirm no write input exposes the virtual key.
   On next only, diff against a disposable schema with an optional invoice field
   `labFutureNote String?`. Review that only the nullable column is added. Deploy
   as `20261231020000_lab_only` in the disposable copy. Verify an empty follow-up diff.
5. With the matching client generated locally and no project DB environment variables,
   set `ROS_A33_DISPOSABLE_UUID` to the independently verified UUID. From backend,
   run `node --import tsx tests/invoice-recovery.mysql84.ts rosa33clean` and repeat
   for `rosa33next`. The probe adds synthetic rows. Tear down only the identified
   temporary server, confirm the listener is gone and discard the lab including secrets.

## Observed results

MySQL reported 8.4.13. Prisma CLI, client and adapter were 6.19.3 with mariadb
3.5.6. Clean replay, populated upgrade and subsequent nullable-column migration
passed. Original fields matched across one role, one employee, four orders, four
invoices covering every status, four line items and two payments. Existing lineage
was null. Only VOID had a null generated key. All three schema comparisons were empty.

Introspection with the existing schema retained `nonVoidOrderId String? @unique @ignore`.
The expression itself is absent from Prisma's representation. No write field was
present in the 107 inspected Invoice create/update input definitions. Never rebuild
from the datamodel alone. A clean diff cannot prove the column remains generated.
Check SHOW CREATE TABLE, actual conditional uniqueness and cascade behavior after
every migration touching invoice or its keys. Review any generated drop or recreation
of the key before deployment.

Both probe targets accepted multiple voids, rejected duplicate slots and branching,
and produced one successful insert and one P2002 in each contention pair. Updating
the synthetic parent ID cascaded and correctly recomputed the generated key.
Prisma reported `meta.modelName = "Invoice"` with these additional fields.

| Conflict | Code | Metadata |
|---|---|---|
| Occupied order slot | P2002 | `target: "invoice_nonVoidOrderId_key"` |
| Second direct successor | P2002 | `target: "invoice_replacesInvoiceId_key"` |
| Reused invoice number | P2002 | `target: "invoice_invoiceNumber_key"` |
| Missing predecessor | P2003 | `constraint: ["replacesInvoiceId"]` |

## Partial DDL failure recovery

MySQL may commit earlier statements even if a later statement fails. Keep reissue
disabled, pause affected writes, retain a backup and capture the failed migration
ledger entry, logs, SHOW CREATE TABLE, indexes and foreign keys. Check the applied
prefix against the exact reviewed migration. Do not reset, edit the baseline,
disable foreign key checks or blindly replay the file.

| Last verified change | Next safe checkpoint |
|---|---|
| Supporting order/status index | Verify the existing order FK, then add nullable lineage and its unique key |
| Lineage column and key | Check dangling references, then add the restrictive self-FK |
| Self-FK | Add the virtual expression and inspect its physical definition |
| Virtual column | Check derived values and duplicate non-null keys before adding uniqueness |
| Generated unique index | Confirm both unique guards and the FK-supporting composite index before dropping legacy uniqueness |
| Legacy index removed | Verify all final constraints, historical fields and financial invariants before ledger reconciliation |

If a checkpoint differs, stop for review. Preserve all records and investigate any
duplicate non-VOID rows. If neither uniqueness guard exists, keep writes stopped
until the invariant is restored. Prefer completing only missing statements in order
under an approved repair plan. After exact final-state verification, reconcile a
failed ledger entry with Prisma migrate resolve --applied for this migration only.
Use --rolled-back only after independently confirming that the pre-migration state
has actually been restored. Neither command repairs DDL. Once history contains
multiple invoices per order, retain the expanded schema and fix forward.
