# Restaurant OS — Project Memory & Engineering Context

> Long-term project memory for ChatGPT/Copilot and future development sessions.
> Treat this file as the source of truth for architecture, decisions, current status, conventions, and important history. Update it after major architectural decisions, dependency changes, migrations, module completions, and workflow decisions.

## 1. Project Identity

**Project:** Restaurant OS  
**Type:** Production-grade restaurant management and operations backend  
**Architecture:** Feature-first modular monolith  
**Deployment model:** Single restaurant  
**Multi-tenancy:** No  
**Branches:** No Branch entity / no branch-level tenancy

Core operational areas:
- Authentication and authorization
- Employee management
- Customers
- Dining tables
- Menu
- Menu variants
- Modifier groups and modifiers
- Orders
- Kitchen
- Inventory
- Billing
- Reporting

## 2. Engineering Philosophy

1. Prefer simple, production-ready solutions.
2. Avoid unnecessary abstraction and over-engineering.
3. Review architecture/business rules before implementation.
4. Keep modules independent and maintainable.
5. Keep business rules in services.
6. Keep database access in repositories where practical.
7. Validate external input with Zod.
8. Never trust client-provided prices or security-sensitive values.
9. Use server-side calculations.
10. Use transactions for atomic operations.
11. Use soft deletion where recovery/history is required.
12. Do not introduce microservices, CQRS, event sourcing, multi-tenancy, etc. without a real requirement.
13. Review large Copilot diffs.
14. Preserve data and solve root causes rather than hiding errors.

## 3. Technology Stack

- Node.js
- Express
- TypeScript
- Prisma ORM
- MySQL
- Zod
- JWT
- bcrypt
- Socket.IO — planned/realtime
- Pino — planned logging
- Swagger/OpenAPI — planned
- Jest — planned
- Docker — planned

Development tools:
- npm
- Git
- Prisma Studio
- PowerShell
- GitHub Copilot

## 4. Prisma Version — IMPORTANT

Intended versions:

- `prisma`: **6.19.3**
- `@prisma/client`: **6.19.3**

Prisma 7 was accidentally introduced previously and caused configuration/schema friction. The project was intentionally returned to Prisma 6.

**Do not casually upgrade to Prisma 7.**

Before any Prisma dependency change:
1. Inspect package.json.
2. Inspect package-lock.json.
3. Inspect schema.prisma.
4. Inspect prisma.config.ts if present.
5. Understand migration compatibility.

Never blindly reinstall Prisma as the first response to a migration problem.

## 5. Prisma Configuration

Intended Prisma 6 configuration:

```prisma
datasource db {
  provider = "mysql"
  url      = env("DATABASE_URL")
}

generator client {
  provider = "prisma-client-js"
}
```

Database:
- MySQL
- Development DB: `restaurant_os`

Useful commands:

```bash
npx prisma validate
npx prisma generate
npx prisma migrate dev
npx prisma migrate status
npx prisma studio
```

Production:

```bash
npx prisma migrate deploy
```

**Never use `prisma migrate reset` casually.**

## 6. Project Structure

```text
backend/
├── prisma/
│   ├── schema.prisma
│   └── migrations/
├── src/
│   ├── config/
│   ├── modules/
│   │   ├── auth/
│   │   ├── employee/
│   │   ├── customer/
│   │   ├── dining-table/
│   │   ├── menu/
│   │   ├── order/
│   │   ├── kitchen/
│   │   ├── inventory/
│   │   ├── billing/
│   │   └── report/
│   ├── middlewares/
│   ├── routes/
│   ├── shared/
│   ├── app.ts
│   └── server.ts
├── .env
├── .env.example
└── tsconfig.json
```

Typical module structure:

```text
module/
├── module.constants.ts
├── module.controller.ts
├── module.repository.ts
├── module.routes.ts
├── module.service.ts
├── module.types.ts
└── module.validation.ts
```

Only create files that are actually needed.

## 7. Request Flow

```text
HTTP Request
   ↓
Route
   ↓
Authentication / Authorization Middleware
   ↓
Validation Middleware
   ↓
Controller
   ↓
Service
   ↓
Repository
   ↓
Prisma
   ↓
MySQL
```

Responsibilities:
- Routes: endpoints and middleware.
- Middleware: auth, authorization, validation, error handling.
- Controllers: request/response handling only.
- Services: business rules, transactions, state transitions, calculations.
- Repositories: database access.
- Validation: strict Zod schemas.

## 8. Module Status

| Module | Status |
|---|---|
| Auth | Completed |
| Employee | Completed |
| Customer | Completed |
| Dining Table | Completed |
| Menu Category | Completed |
| Menu Item | Completed |
| Menu Variant | Completed |
| Modifier Group | Completed |
| Modifier | **Completed** |
| Order | **Next** |
| Kitchen | Planned |
| Inventory | Planned |
| Billing | Planned |
| Report | Planned |

## 9. Authentication & Authorization

Uses:
- JWT access token
- JWT refresh token
- hashed refresh token in DB
- logout/revocation
- trusted employee role lookup

Access token lifetime currently around 15 minutes.

Roles:
```text
ADMIN
MANAGER
WAITER
CASHIER
CHEF
```

Employee constants explicitly include ADMIN and MANAGER; operational roles may exist in DB.

Development seed:
- Bootstrap requires SEED_ADMIN_NAME, SEED_ADMIN_EMAIL, and SEED_ADMIN_PASSWORD.
- Seed runs never hardcode a password or overwrite an existing administrator password.
- See SECURITY-DEPLOYMENT.md for setup and safe credential-rotation guidance.
Security:
- Never trust client role.
- Never store plaintext passwords.
- Never expose secrets.
- Production errors must not expose stack traces/internal DB details.

## 10. Customer

Implemented and tested.

Important validation middleware shape:

```ts
{
  body,
  params,
  query
}
```

Schemas must match this shape; unused sections should be optional.

Use strict Zod. PATCH operations should require at least one field when applicable.

## 11. Dining Table

Implemented.

It will integrate strongly with Order and Billing.

DINE_IN table rules must be explicitly reviewed before Order implementation. Do not invent business rules.

## 12. Menu Core

Implemented.

Category routes:
```text
GET    /api/v1/menu/categories
GET    /api/v1/menu/categories/:id
POST   /api/v1/menu/categories
PATCH  /api/v1/menu/categories/:id
DELETE /api/v1/menu/categories/:id
PATCH  /api/v1/menu/categories/:id/restore
```

Item routes:
```text
GET    /api/v1/menu/items
GET    /api/v1/menu/items/:id
POST   /api/v1/menu/items
PATCH  /api/v1/menu/items/:id
PATCH  /api/v1/menu/items/:id/availability
DELETE /api/v1/menu/items/:id
PATCH  /api/v1/menu/items/:id/restore
```

Read roles:
```text
ADMIN MANAGER WAITER CASHIER CHEF
```

Create/update/delete/restore:
```text
ADMIN MANAGER
```

Availability:
```text
ADMIN MANAGER WAITER CHEF
```

Soft delete uses `deletedAt`. Normal reads exclude deleted records. Deleted categories hide their items. Restoring an item under a deleted category returns conflict.

## 13. Menu Variant

Implemented and tested.

```prisma
model MenuVariant {
  id         String   @id @default(cuid())
  menuItemId String
  menuItem   MenuItem @relation(fields: [menuItemId], references: [id])
  name       String
  price      Decimal @db.Decimal(10, 2)
  isDefault  Boolean @default(false)
  orderItems OrderItem[]
  createdAt  DateTime @default(now())
  updatedAt  DateTime @updatedAt
  deletedAt  DateTime?
  @@unique([menuItemId, name])
  @@map("menuvariant")
}
```

Routes:
```text
GET    /api/v1/menu/items/:menuItemId/variants
GET    /api/v1/menu/variants/:id
POST   /api/v1/menu/items/:menuItemId/variants
PATCH  /api/v1/menu/variants/:id
DELETE /api/v1/menu/variants/:id
PATCH  /api/v1/menu/variants/:id/restore
```

Rules:
- Parent MenuItem exists and is active.
- Soft delete/restore.
- `menuItemId` immutable.
- Duplicate active names rejected.
- Restoring a default variant clears other active defaults.
- Restore fails if parent item is deleted/inactive.

Automated integration: **24 passed, 0 failed**.

## 14. Modifier Group

Implemented and tested.

Rules:
- Parent MenuItem exists and is active.
- Name required.
- Active duplicate name within same MenuItem -> 409.
- Deleted group does not block a new active group with same name.
- Soft delete/restore.
- `menuItemId` immutable.
- `minSelect <= maxSelect`.
- Restore requires active parent.
- Restore conflicts with active duplicate.

A historical bug was fixed: duplicate lookup now explicitly filters `deletedAt: null`.

Focused integration result: **25/25 passed**.

## 15. Modifier — COMPLETED

Current intended model:

```prisma
model Modifier {
  id              String        @id @default(cuid())
  modifierGroupId String
  modifierGroup   ModifierGroup @relation(fields: [modifierGroupId], references: [id])

  name            String
  priceAdjustment Decimal @default(0) @db.Decimal(10, 2)
  isAvailable     Boolean @default(true)

  orderItemModifiers OrderItemModifier[]

  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
  deletedAt DateTime?

  @@map("modifier")
}
```

### Critical uniqueness decision

We intentionally removed:

```prisma
@@unique([modifierGroupId, name])
```

Reason: soft deletion must allow a new active modifier to reuse a deleted modifier's name.

Active uniqueness is application-level:

```text
modifierGroupId + name + deletedAt = null
```

Trade-off: a small concurrency/race-condition possibility is accepted for V1.

Do not reintroduce the DB unique constraint without revisiting this decision.

Routes:
```text
GET    /api/v1/menu/modifier-groups/:modifierGroupId/modifiers
GET    /api/v1/menu/modifiers/:id
POST   /api/v1/menu/modifier-groups/:modifierGroupId/modifiers
PATCH  /api/v1/menu/modifiers/:id
PATCH  /api/v1/menu/modifiers/:id/availability
DELETE /api/v1/menu/modifiers/:id
PATCH  /api/v1/menu/modifiers/:id/restore
```

Rules:
- Parent ModifierGroup exists and is active.
- Parent MenuItem is active.
- Name required.
- `priceAdjustment` defaults to 0.
- `isAvailable` defaults to true.
- Active duplicate in same group -> 409.
- Deleted modifier does not block creating same name.
- Modifier group immutable on PATCH.
- Delete = soft delete.
- Restore requires active group/item.
- Restore fails on active duplicate.

Authorization:
Read:
```text
ADMIN MANAGER WAITER CASHIER CHEF
```
Create/update/delete/restore:
```text
ADMIN MANAGER
```
Availability:
```text
ADMIN MANAGER WAITER CHEF
```

### Manual verification

Verified:
- Create modifier: success.
- Update: success.
- Availability: success.
- Active duplicate: 409.
- Soft delete: success.
- Recreate same name after deletion: success.
- Restore with no active duplicate: success.
- Restore with active duplicate: 409.

Therefore:

```text
Modifier Core = COMPLETE
```

## 16. Prisma Migration Incident — Historical Context

Migration created for removing Modifier unique constraint:

```text
20260813054841_remove_modifier_name_unique_constraint
```

Initially generated SQL incorrectly included:
```sql
ALTER TABLE `modifier` DROP FOREIGN KEY `modifier_modifierGroupId_fkey`;
DROP INDEX `modifier_modifierGroupId_name_key` ON `modifier`;
ALTER TABLE `orderitem`
ADD CONSTRAINT `orderitem_variantId_fkey` ...;
```

The unrelated OrderItem FK failed because it already existed:

```text
Duplicate foreign key constraint name 'orderitem_variantId_fkey'
```

A simplified migration containing only:
```sql
DROP INDEX `modifier_modifierGroupId_name_key` ON `modifier`;
```
then failed in the Prisma shadow DB:

```text
P3006
MySQL 1553
Cannot drop index ... needed in a foreign key constraint
```

Reason: the composite unique index also served as the child-side index needed by the Modifier → ModifierGroup foreign key.

Prisma 7 also appeared unexpectedly during the incident. Copilot subsequently repaired the configuration and reported:
- Prisma 6.19.3 restored
- `prisma validate` passed
- `prisma migrate status` reported database schema up to date
- `prisma generate` passed
- `npm run build` passed
- no destructive DB changes

Current state is trusted as working.

### Recovery rule

If migration issues recur:
1. Do not reset DB.
2. Do not delete migration history.
3. Inspect package versions first.
4. Inspect schema/migrations.
5. Inspect actual DB constraints/indexes.
6. Understand MySQL FK/index dependencies.
7. Reconcile migration history with actual DB state.
8. Only then change migration SQL.

## 17. Order Schema

Order is the next module.

Enums:
```prisma
enum OrderType {
  DINE_IN
  TAKEAWAY
  DELIVERY
}

enum OrderStatus {
  PENDING
  ACCEPTED
  PREPARING
  READY
  SERVED
  COMPLETED
  PAID
  CANCELLED
}
```

Order:
```prisma
model Order {
  id String @id @default(cuid())

  tableId String?
  table   DiningTable? @relation(fields: [tableId], references: [id], onDelete: SetNull)

  customerId String?
  customer   Customer? @relation(fields: [customerId], references: [id], onDelete: SetNull)

  employeeId String
  employee   Employee @relation(fields: [employeeId], references: [id], onDelete: Restrict)

  orderType   OrderType
  status      OrderStatus @default(PENDING)
  totalAmount Decimal @default(0) @db.Decimal(10, 2)

  items         OrderItem[]
  invoice       Invoice?
  kitchenTicket KitchenTicket?

  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
  deletedAt DateTime?

  @@index([employeeId])
  @@index([customerId])
  @@index([tableId])
  @@index([status])
  @@index([createdAt])
  @@map("order")
}
```

OrderItem:
```prisma
model OrderItem {
  id String @id @default(cuid())

  orderId String
  order   Order @relation(fields: [orderId], references: [id], onDelete: Cascade)

  variantId String
  variant   MenuVariant @relation(fields: [variantId], references: [id])

  quantity Int
  price    Decimal @db.Decimal(10, 2)
  notes    String?

  modifiers         OrderItemModifier[]
  kitchenTicketItem KitchenTicketItem?

  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  @@index([orderId])
  @@index([variantId])
  @@map("orderitem")
}
```

OrderItemModifier:
```prisma
model OrderItemModifier {
  id String @id @default(cuid())

  orderItemId String
  orderItem   OrderItem @relation(fields: [orderItemId], references: [id])

  modifierId String
  modifier   Modifier @relation(fields: [modifierId], references: [id])

  priceAdjustment Decimal @db.Decimal(10, 2)

  createdAt DateTime @default(now())

  @@unique([orderItemId, modifierId])
  @@index([modifierId], map: "orderitemmodifier_modifierId_idx")
  @@map("orderitemmodifier")
}
```

## 18. Order Core — Planned Rules

Before implementation, explicitly review:
- DINE_IN table requirement.
- TAKEAWAY/DELIVERY table restrictions.
- Customer rules.
- Roles allowed to create/update orders.
- Status transition roles.
- Whether orders can be edited after ACCEPTED.
- Cancellation rules.
- Soft delete/restore rules.
- Required modifier groups.
- Min/max modifier selection.
- Price snapshots.
- Total calculation.
- Menu/variant availability rules.
- Table occupancy behavior.
- Transaction boundaries.
- Kitchen integration.

Creation must be one transaction:
```text
Order + OrderItems + OrderItemModifiers
```

Never trust client price. Server reads MenuVariant.price and snapshots it into OrderItem.price.

Modifier price comes from Modifier.priceAdjustment and snapshots into OrderItemModifier.priceAdjustment.

Formula:
```text
item subtotal =
(variant price + selected modifier adjustments) × quantity

order total = sum(item subtotals)
```

Employee identity comes from authenticated user.

New order status:
```text
PENDING
```

Customer is optional.

DINE_IN table rules must be decided before implementation.

## 19. Planned Order Lifecycle

Candidate:
```text
PENDING → ACCEPTED → PREPARING → READY → SERVED → COMPLETED → PAID
```

Cancellation from appropriate pre-terminal states:
```text
PENDING → CANCELLED
ACCEPTED → CANCELLED
PREPARING → CANCELLED
READY → CANCELLED
```

Terminal:
```text
PAID
CANCELLED
```

Do not allow arbitrary status PATCHes. Centralize transitions in the Order service.

Potential soft-delete restriction:
- PENDING/CANCELLED may be deletable.
- COMPLETED/PAID should not be deleted.
- Restore rules must be finalized.

## 20. Planned Order Routes

```text
GET    /api/v1/orders
GET    /api/v1/orders/:id
POST   /api/v1/orders
PATCH  /api/v1/orders/:id
PATCH  /api/v1/orders/:id/status
DELETE /api/v1/orders/:id
PATCH  /api/v1/orders/:id/restore
```

Potential filters:
```text
page
limit
status
orderType
tableId
customerId
employeeId
```

Baseline authorization needs review before implementation.

## 21. Kitchen

Planned:
- KitchenTicket
- KitchenTicketItem
- preparation workflow
- realtime updates via Socket.IO

Order remains source of truth for order state. Kitchen should not arbitrarily mutate unrelated order data.

## 22. Inventory

Planned:
- ingredients
- stock
- stock movements
- receiving
- wastage
- low-stock thresholds
- menu-item ingredient consumption

Design after Order/Kitchen foundations.

## 23. Billing

Planned:
- invoice
- subtotal
- taxes
- discounts
- service charges if required
- payment
- payment methods
- invoice status

Do not duplicate order pricing logic. Billing should consume finalized order information.

## 24. Reporting

Planned:
- sales
- orders
- popular menu items
- employee activity
- inventory
- payment summaries
- daily/monthly trends

Reports should not become transactional business logic.

## 25. Realtime

Socket.IO is planned for operational realtime events such as:
```text
order.created
order.accepted
order.preparing
order.ready
order.served
order.cancelled
kitchen.ticket.updated
table.status.updated
```

Do not introduce realtime into every module by default.

## 26. Error Handling

Preferred success:
```json
{
  "success": true,
  "message": "Operation successful",
  "data": {}
}
```

Preferred error:
```json
{
  "success": false,
  "message": "Meaningful error message"
}
```

Production must not expose stack traces, SQL, filesystem paths, or secrets.

## 27. Validation

Use strict Zod.

Expected status semantics:
```text
400 Bad Request
401 Unauthorized
403 Forbidden
404 Not Found
409 Conflict
```

PATCH should require at least one mutable field where business rules require it.

## 28. Soft Delete

Use:
```prisma
deletedAt DateTime?
```

Active:
```text
deletedAt IS NULL
```

Deleted:
```text
deletedAt IS NOT NULL
```

Normal reads exclude deleted records.

For Modifier and Modifier Group, only active records participate in active-name uniqueness.

## 29. Database Principles

- Use foreign keys.
- Prefer InnoDB.
- Index real query paths.
- Use Decimal for money.
- Avoid floating-point money.
- Explicitly choose `onDelete` semantics.
- Snapshot historical order prices.
- Do not add indexes blindly.
- Do not add unique constraints that conflict with soft-delete rules.

## 30. Money

Use:
```prisma
Decimal @db.Decimal(10, 2)
```

Never trust client monetary values.

Calculations must be deterministic.

## 31. API Versioning

Current prefix:
```text
/api/v1
```

Keep `/v1` consistent.

## 32. Testing Strategy

Current:
- manual PowerShell API tests
- temporary integration harnesses
- build/type checks

Planned:
- Jest unit tests
- integration tests
- end-to-end critical workflows

Every module should test:
- happy path
- validation
- authorization
- not found
- duplicates
- soft delete
- restore
- state transitions
- transaction rollback
- edge cases

PowerShell `Invoke-RestMethod` throws on 4xx/5xx. A correct 409 can therefore appear as a PowerShell exception; inspect the response body/status.

## 33. Git Hygiene

Never blindly:
```bash
git add .
```

Stage exact intended files.

Known unrelated artifacts that appeared outside backend:
```text
../prisma-test/
../restaurant_os_advanced_erd_p4.html
../restaurant_os_core_erd_p1.html
../restaurant_os_inventory_erd_p3.html
../restaurant_os_kitchen_erd_p2.html
../restaurant_os_master_erd.html
../schema (1).prisma
../schema (2).prisma
../schema.prisma
```

Do not add these unless explicitly requested.

Before commit:
```bash
git status
git diff
```

## 34. Copilot Rules

Copilot is an implementation assistant, not an authority.

When giving Copilot tasks:
1. State exact business rules.
2. Tell it not to over-engineer.
3. Tell it not to modify unrelated modules.
4. Tell it not to reset/delete data.
5. Tell it to build/test.
6. Ask for changed files and reasoning.
7. Review large diffs before accepting.

## 35. Historical Lessons

### Migration failures
Do not assume a migration is independent of DB indexes/FKs. A composite unique index can support a foreign key.

### Prisma major versions
Prisma 7 introduced friction; Prisma 6.19.3 is the intended version.

### Soft delete + uniqueness
Standard DB uniqueness conflicts with reusable names after soft delete. Modifier intentionally uses active-only application uniqueness for V1.

### Race conditions
Application duplicate checks can race. Accepted for Modifier V1. Revisit only if concurrency requirements demand it.

### Manual testing
Critical business rules should be manually verified before closing a module.

### Root causes
Do not repeatedly edit migration files without understanding schema, generated migration, actual DB state, migration history, and Prisma version/config.

## 36. Current Project State — 2026-08-13

Stable:
```text
Auth                 ✅
Employee             ✅
Customer             ✅
Dining Table         ✅
Menu Category        ✅
Menu Item            ✅
Menu Variant         ✅
Modifier Group       ✅
Modifier             ✅
```

Next:
```text
Order Core
```

Later:
```text
Kitchen
Inventory
Billing
Report
Realtime
Production hardening
Automated test suite
Swagger
Logging
Docker/deployment
```

## 37. Immediate Next Step

Before writing Order Core code, review and finalize:
1. DINE_IN table requirement.
2. TAKEAWAY/DELIVERY table restrictions.
3. Customer rules.
4. Order creation/update roles.
5. Status transition roles.
6. Edit-after-ACCEPTED policy.
7. Cancellation policy.
8. Soft delete/restore.
9. Modifier group min/max rules.
10. Price snapshots.
11. Total calculation.
12. Menu/variant availability.
13. Table occupancy.
14. Transaction boundaries.
15. Kitchen integration.

Do not implement Order until these rules are reviewed.

## 38. Decision Log

| Date | Decision | Reason |
|---|---|---|
| 2026-07 | Feature-first modular monolith | Simple, maintainable architecture for one restaurant |
| 2026-07 | No Restaurant/Branch entities | Product is single-restaurant |
| 2026-07 | Prisma 6.19.3 | Stable intended project configuration |
| 2026-08 | Modifier DB unique constraint removed | Required soft-delete name reuse |
| 2026-08 | Modifier active uniqueness in service/repository | V1 simplicity; race-condition trade-off accepted |
| 2026-08 | Modifier Core completed | CRUD, availability, delete/restore, duplicate rules verified |
| 2026-08 | Order Core next | Core transactional domain |

## 39. Context Recovery Instructions

If a future chat becomes very large:
1. Read this README first.
2. Treat it as project memory/source of truth.
3. Check Current Project State.
4. Check Immediate Next Step.
5. Check Prisma Version before dependency work.
6. Check Prisma Migration Incident before migration work.
7. Do not repeat completed modules unless requested.
8. Do not ask the user to repeat information already documented here.
9. If repository state may have changed, inspect actual files before assuming.
10. Update this README after major milestones.

## 40. Non-Negotiables

Never:
- reset the database to solve a normal migration issue
- delete migration history to hide a problem
- trust client prices
- allow arbitrary order status changes
- expose production stack traces
- add unnecessary abstractions
- introduce multi-tenancy without a product decision
- casually upgrade Prisma major versions
- blindly use `git add .`
- blindly accept large Copilot changes

Always:
- validate
- authorize
- use transactions for atomic operations
- snapshot historical prices
- protect state transitions
- review migration SQL
- review large Copilot diffs
- test business edge cases
- preserve data
- update this README after major milestones

## 41. Completion Philosophy

The goal is not the largest codebase.

The goal is:

```text
Correct
+
Maintainable
+
Secure
+
Testable
+
Business-accurate
+
Production-ready
```

with the minimum complexity necessary.
