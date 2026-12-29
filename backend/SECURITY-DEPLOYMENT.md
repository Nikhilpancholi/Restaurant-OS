# Railway staging security notes

## Phase 2D database initialization boundaries

Only the existing MySQL80 service on port 3306 is protected as out of scope.
The compatibility schema `restaurant_os_adapter_compat` on port 3307 is also
protected and must not be reused by integration or rehearsal tooling.

The future authorized targets are:

- Rehearsal: `127.0.0.1:3307/restaurant_os_init_rehearsal`
- Integration: `127.0.0.1:3307/restaurant_os_integration_test`

Both require explicit authorization variables:

- `INTEGRATION_TEST_AUTHORIZATION=1`
- `REHEARSAL_AUTHORIZATION=1`

The authorization variables are fail-closed control signals, not database
credentials. Dedicated schema-scoped credentials must be supplied through
process-level environment variables and a protected local mechanism. Root,
administrative, and global-grant accounts are rejected.

Strict TLS is required. `DATABASE_URL` must use `sslaccept=strict` and
`sslcert` with the lab public CA path. Runtime `DB_SSL_CA` must contain a
matching trusted PEM, and `rejectUnauthorized=true` is preserved.
The integration identity guard separately checks that the active session
negotiated TLS and that the isolated server requires secure transport. A
negotiated TLS cipher does **not** prove the database account has an account-
level `REQUIRE SSL` policy. The least-privileged integration account cannot
read MySQL's account metadata, so this policy must be verified independently
from authorized account-provisioning evidence (or by an authorized DBA query);
the test guard does not claim to verify it.
No independent account-level `REQUIRE SSL` verification evidence is recorded
in this repository; obtain and retain authorized provisioning or DBA evidence
before treating that account policy as confirmed.

The legacy [tests/setup.ts](./tests/setup.ts) no longer uses root credentials,
port 3306, or unsafe environment fallbacks. `npm test` excludes destructive
integration files. Existing integration scripts now use the fail-closed
integration Vitest configuration:

- `npm run test:integration`
- `npm run test:order`
- `npm run test:inventory`

Each command is blocked until the dedicated integration authorization and
configuration are present. The compatibility suite remains a separate
`test:mariadb-compat` command.

The rehearsal runner is available as `npm run db:rehearsal`, but it does not
run migrations or seeds unless `REHEARSAL_AUTHORIZATION=1` and all target,
process, TLS, schema-emptiness, and credential guards pass. Phase 2D.3 requires
separate approval for database/account creation and execution. Wrong host,
wrong port, wrong schema, privileged account, permissive TLS, unexpected
active migration directories, or a nonempty rehearsal schema stop the runner
before migration commands.

## Phase 2C closure summary

Phase 2C migrated all implemented module controllers to consume Zod output from
`res.locals.validated`; raw request fields are not used for migrated module
inputs. The shared accessor rejects missing or partially missing validated
sections. Authentication distinguishes JWT failures from repository failures,
and the global middleware classifies recognized Prisma connectivity and unique
constraint errors while preserving explicit business `AppError` instances.

JWT durations use positive whole-second values: `ms`, `s`, `m`, `h`, `d`, and
`w`. Unitless values are intentionally rejected at startup. Signing uses
numeric seconds, refresh database expiration uses the signed refresh token's
`exp` claim, and refresh-cookie `maxAge` is derived from the remaining lifetime
of that verified signed JWT. Production cookie code does not fall back to a
normalized lifetime for malformed or unsigned refresh-token metadata.

No mocked database-independent test proves Railway, MySQL fault injection,
real refresh persistence, or real Billing/Inventory transactions. Phase 2E
must run an authorized isolated database integration suite covering:

1. Access-token and refresh-token login, rotation, revocation, and expiration.
2. Menu categories, items, variants, modifiers and availability.
3. Order creation, lifecycle, kitchen synchronization and table lifecycle.
4. Inventory stock transactions, wastage, usage and purchase receiving.
5. Billing invoice snapshots, taxes, discounts, payment idempotency and
   concurrent payments.
6. Real P2002/P2003/P2025/P2014/P1001/P1017 behavior.
7. Railway proxy CIDRs, CORS, cookies and database TLS.

## Authentication rate limits

The public login endpoint allows 60 failed requests per client IP in a fixed
15-minute window. Successful login responses do not consume the quota.
Refresh-token operations on the refresh and logout endpoints allow 120 requests
per client IP in the same window. Both limits return the API error envelope and
standard rate-limit headers, including `Retry-After`. These thresholds leave
room for employees sharing a restaurant's public IP while still bounding
repeated authentication attempts.

The limiter uses its built-in in-memory store. It tracks at most 10,000
distinct client-IP keys; further new keys share one overflow bucket until
tracked keys expire. This hard cap bounds memory under high-cardinality traffic,
but can temporarily throttle new clients if the cap is reached. Entries expire
after 15 minutes without activity; the rate-limit counters use the library's
fixed 15-minute window. Counters are local to each running process:
restarting an instance clears them, and multiple replicas each provide a
separate allowance. This is suitable only while staging runs a single backend
instance, not a distributed rate-limit guarantee. Revisit the design before
scaling to multiple replicas.

Express proxy trust is disabled. For rate-limit keys only, the middleware uses
a syntactically valid `X-Real-IP` only when the TCP peer address falls within
`TRUSTED_PROXY_CIDRS`; otherwise it uses the socket address. It never uses
`X-Forwarded-For`. The default trusted-proxy list is empty, so no client-supplied
proxy header is trusted in local development or production by default.

Railway documents `X-Real-IP` as the public client's remote address, but does
not publish a trusted source-CIDR list for the edge in the referenced public
networking specifications. Before setting `TRUSTED_PROXY_CIDRS`, verify the
socket peer and header behavior from the deployed service, and configure only
the exact verified proxy ranges. Do not trust all private ranges or `0.0.0.0/0`
or `::/0`: private networking also permits service-to-service traffic.
Without a verified range, public clients behind one edge may share the edge
socket-IP quota. This is fail-closed against spoofing, but could throttle
legitimate traffic until the ingress is verified.

Before relying on these limits in staging:

1. Keep the backend reachable publicly only through its Railway public ingress.
2. From a controlled external client, submit repeated failed logins while
   varying forged `X-Real-IP` and `X-Forwarded-For` values. Confirm Railway
   supplies the observed `X-Real-IP` and socket peer, and that requests still
   reach 429 after 60 failures with `Retry-After`.
3. Confirm legitimate clients with different public IPs receive independent
   quotas, and verify cookie behavior over HTTPS.
4. If traffic can reach the service over a private path from untrusted clients,
   remove that path or revise the trusted-ingress design before public use.

## Browser authentication, cookies, and CSRF

## JWT duration configuration

`JWT_ACCESS_EXPIRES_IN` and `JWT_REFRESH_EXPIRES_IN` accept only a positive
whole-second duration in the grammar `<integer><unit>`, where units are `ms`,
`s`, `m`, `h`, `d`, and `w`. Unitless values such as `120` are rejected.
Sub-second values such as `500ms` are rejected. `1000ms`, `15m`, `1h`, and
`7d` are valid. Application startup rejects invalid values without a fallback
to a default.

The configured lifetime is normalized to seconds once at startup. Access and
refresh JWTs are signed with numeric second values. Refresh database
expiration and refresh-cookie `maxAge` are derived from the signed refresh
token's `exp` claim, preventing independent drift and accounting for elapsed
time between signing and response generation.

The configured CORS origins are exact origins; wildcard entries are rejected.
Credentialed CORS responses are only sent for the allowlist (plus local
development origins). Login, refresh, and logout also enforce an origin policy:
an `Origin` header must match the allowlist; if absent, a `Referer` origin must
match. `Origin: null`, malformed values, and untrusted origins are rejected.
When both headers are absent, only `application/json` requests are accepted.
This preserves non-browser Postman use without treating missing headers as
trusted: set an allowed `Origin`, or send JSON. Cross-origin browser JSON
requests require a preflight, which the exact CORS policy rejects for untrusted
origins; form submissions without origin metadata are rejected. No new
frontend-specific CSRF header or token exchange is required.

The refresh cookie is `HttpOnly`, host-only, scoped to `/api/v1`, and expires
with `JWT_REFRESH_EXPIRES_IN`. Creation and clearing use the same `Secure`,
`SameSite`, and path attributes. `SameSite=None` always implies `Secure`;
production cookies are always Secure. The refresh token is not returned in
response bodies; the existing access-token response contract is unchanged.

For a Vercel frontend calling a Railway API from a different site, configure
`AUTH_COOKIE_SAME_SITE=none`, use HTTPS, and make browser requests with
`credentials: "include"` (or the equivalent credentials setting) for login,
refresh, and logout so the browser stores and sends the refresh cookie. CORS
must list the exact deployed frontend origin and allow credentials. Keep the
existing access-token response contract; do not read or expose the refresh
cookie from frontend JavaScript. Browser third-party-cookie restrictions may
still block cross-site cookies even with `SameSite=None; Secure`; same-site
custom domains or a same-site backend-for-frontend may be needed if browsers
block them.

The repository currently has no frontend authentication client to verify
against this contract. Validate cookie storage, refresh, and logout from the
actual deployed frontend before staging sign-off.

Railway's MySQL template is private by default. Railway documents that traffic
between services in one environment is encrypted over WireGuard. Use the
private `MYSQL_URL` and matching `MYSQLHOST`/`MYSQLPORT`/`MYSQLUSER`/
`MYSQLPASSWORD`/`MYSQLDATABASE` references, not a public TCP proxy, for staging.
The runtime now requires `DB_SSL_CA` in production and configures the MariaDB
adapter with that CA and `rejectUnauthorized: true`; local development/test
may omit it. Supply a valid CA PEM that verifies the database certificate and
matches the `DB_HOST` server identity. Do not use an empty placeholder or
disable certificate verification. Railway's public docs do not establish
whether its MySQL service exposes a client-verifiable TLS certificate/CA.
Confirm this before deployment; if Railway does not provide one, verified TLS
cannot be configured and staging remains blocked pending an approved secure
connector/network design. WireGuard encryption alone is not treated as proof
of MySQL server identity.

Prisma 6.19.3, Prisma Client 6.19.3, and `@prisma/adapter-mariadb` 6.19.3 remain
the pinned Prisma versions. The adapter's transitive `mariadb` dependency is
narrowly overridden to `mariadb@3.5.6`. Before/after npm audits changed from
9 findings (5 high, 4 moderate) to 7 findings (4 high, 3 moderate) on the full
dependency graph, and from 6 findings (5 high, 1 moderate) to 4 findings
(4 high, 0 moderate) for production dependencies. The seven MariaDB 3.4.5
connector advisories were removed.

The override is retained because Phase 2B.4C verified the real Prisma adapter
and shipped application TLS configuration against isolated MySQL 8.0.32. The
compatibility suite passed 8/8 tests, including TLS identity failures, pool
behavior, transactions, Decimal values, and representative Billing workflows.
The adapter fixes the IP-host TLS identity defect observed with 3.4.5 and
requires no application-model or migration changes.

Remove the override only after approval of a compatible Prisma/adapter release
line that is itself reproducible and passes the dedicated compatibility suite
against a TLS-enabled disposable MySQL instance. A different 3.x release must
not be adopted without re-running the suite and negative TLS tests.

## Remaining npm advisories

The remaining four high findings are Prisma tooling vulnerabilities, not
runtime HTTP vulnerabilities:

- `prisma@6.19.3` and `@prisma/config@6.19.3` are the Prisma metapackage and
  CLI configuration package. They depend on `deepmerge-ts@7.1.5` and
  `effect@3.21.0`.
- `deepmerge-ts@7.1.5` is affected by GHSA-ggr8-5vv4-36mx: stack exhaustion
  when merging recursive object graphs. A patched 8.x release exists, but
  adopting it requires a separately approved compatibility/override decision.
- `effect@3.21.0` is affected by GHSA-7589-6fvf-x4pw: ReDoS in
  `Schema.TemplateLiteral` compiled regex handling. Effect 3.22.1 is patched,
  but it is pinned by Prisma 6.19.3 and no Prisma major upgrade or additional
  override is authorized.

The deepmerge and Effect findings are confined to Prisma CLI/config, build,
migration, and development tooling. The application runtime imports
`@prisma/client` and the MariaDB adapter, not the CLI configuration package.
Untrusted HTTP request data does not reach the affected deep merge or
`Schema.TemplateLiteral` functionality. Temporary documented risk acceptance
is reasonable until a compatible Prisma 6 maintenance release or an approved
independent remediation is available. Do not upgrade to Prisma 7.

Prisma is currently a development dependency, while `@prisma/client` and
`@prisma/adapter-mariadb` are production dependencies. Railway builds should
install development dependencies in the build stage so `prisma generate` and
pre-deployment `prisma migrate deploy` remain available. Runtime image/startup
does not need the Prisma CLI after generation. Confirm that Railway migration
or release commands run on the build artifact with the toolchain installed and
the private database variables available.

The remaining moderate ESLint/minimatch findings are development-only.
Minimatch 11.0.8 or 11.0.28 is patched for the advisory ranges, but the
repository has only been tested with minimatch 10.2.6 through the current
ESLint dependency. The minimal maintenance options are an ESLint/minimatch
compatible update or a focused review of the lint toolchain; do not run
blanket `npm audit fix` or broad dependency upgrades. This is a deferred
development-maintenance item, not a runtime deployment blocker.

## Prisma CLI and migration TLS

The runtime MariaDB adapter verifies `DB_SSL_CA` and the server identity.
`prisma.config.ts` is separate: it validates `DATABASE_URL` and supplies it to
Prisma CLI commands, but it does not add the runtime `DB_SSL_CA` verification
policy. Prisma migrations therefore require their own verified MySQL URL/TLS
configuration, including a URL/host that matches the Railway certificate's
identity. Do not add `sslaccept=accept_invalid_certs` or `sslmode=disable`.
Confirm the exact Railway-supported Prisma CLI TLS parameters and private-URL
certificate behavior in staging before running `prisma migrate deploy`.

## Isolated security and compatibility tests

Run `npm run test:security` from `backend/`. This suite uses
`vitest.security.config.ts` and synthetic environment values; it does not load
the integration-test setup, initialize Prisma, connect to MySQL, or run seed or
migration commands. The default integration Vitest configuration excludes
these tests so they cannot accidentally inherit its database-connected setup.

The MariaDB compatibility suite is excluded from the normal Vitest include
patterns and must be run only with `npm run test:mariadb-compat`. The script
also runs the preflight guard before the compatibility tests. Its dedicated
configuration validates `NODE_ENV=test`, `DATABASE_URL`, all `DB_*` settings,
the approved host/port/database/user, TLS CA paths, and shadow database
absence before importing application configuration or making a connection.
It rejects port 3306 and any database identity that is not
`restaurant_os_adapter_compat` on `127.0.0.1:3307`.

Supply the disposable credentials and CA data only through process environment
variables backed by the lab's protected local mechanism. Never add decrypted
passwords or private keys to `.env`, `.env.test`, source files, logs, or Git.
The lab directory remains outside the repository. Normal application test
commands must not run or import the compatibility setup.

## Administrator bootstrap and rotation

`SEED_ADMIN_NAME`, `SEED_ADMIN_EMAIL`, and `SEED_ADMIN_PASSWORD` are required
only when intentionally running the seed command. The password must be at
least 12 characters and no more than 72 UTF-8 bytes (bcrypt's input limit).
Supply these values through a secure, temporary
environment configuration; never commit populated values or print them in
logs. Remove the bootstrap values from Railway after initialization.

Role creation remains idempotent. The seed creates the configured administrator
only when that email and no non-deleted administrator record already exist. If
the configured email already belongs to an administrator, the seed reports that
the account is unchanged; it never resets an existing password. An email
already assigned to a non-administrator stops the seed instead of changing
that account. Existing local development administrators are therefore
unaffected by re-running the seed; a first-time local seed requires the same
explicit bootstrap variables.

To rotate an administrator that was created using previously shared or
committed credentials, do not expect a seed rerun to reset it. Sign in through
an authorized administrator account, create a replacement administrator with a
new unique password, verify its login and permissions, then deactivate the
legacy account. If no trusted administrator can sign in, use a controlled
account-recovery procedure with database access restricted to authorized
operators; do not restore a default password or expose credentials in source
control.
