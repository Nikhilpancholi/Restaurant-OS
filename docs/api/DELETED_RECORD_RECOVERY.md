# Deleted Record Discovery

All endpoints below are under `/api/v1`, require a bearer access token, and
return a paginated `data` array with module-specific pagination metadata.
Discovery is restricted to the same roles permitted to restore each record:
`ADMIN` and `MANAGER`. Other authenticated roles receive `403`.
Successful discovery returns HTTP `200` in the standard API response envelope;
invalid query parameters return `400`.

The endpoints return only soft-deleted records. Customer discovery deliberately
returns only `id`, `name`, and `deletedAt`; it omits customer contact details,
loyalty data, and order history. Deleted order summaries omit customer and
employee details, line items, and financial amounts. Supplier contact fields
and ingredient costs are also omitted.

| Record | Discovery endpoint | Existing restore endpoint | Query filters | Summary fields |
|---|---|---|---|---|
| Customers | `GET /customers/deleted` | `PATCH /customers/:id/restore` | `page`, `limit`, `search` (name only) | `id`, `name`, `deletedAt` |
| Dining tables | `GET /dining-tables/deleted` | `PATCH /dining-tables/:id/restore` | `page`, `limit`, `search`, `status`, `floor` | Table safe response fields and `deletedAt` |
| Menu categories | `GET /menu/categories/deleted` | `PATCH /menu/categories/:id/restore` | `page`, `limit`, `search`, `isActive` | `id`, `name`, `deletedAt` |
| Menu items | `GET /menu/items/deleted` | `PATCH /menu/items/:id/restore` | `page`, `limit`, `search`, `categoryId`, `isAvailable` | `id`, `categoryId`, category ID/name, item name, availability, `deletedAt` |
| Menu variants | `GET /menu/items/:menuItemId/variants/deleted` | `PATCH /menu/variants/:id/restore` | `page`, `limit`, `search` | `id`, `menuItemId`, name, price, default flag, `deletedAt` |
| Modifier groups | `GET /menu/items/:menuItemId/modifier-groups/deleted` | `PATCH /menu/modifier-groups/:id/restore` | `page`, `limit`, `search` | Group ID, parent ID, name, selection settings, `deletedAt` |
| Modifiers | `GET /menu/modifier-groups/:modifierGroupId/modifiers/deleted` | `PATCH /menu/modifiers/:id/restore` | `page`, `limit`, `search` | Modifier ID, parent ID, name, price adjustment, availability, `deletedAt` |
| Orders | `GET /orders/deleted` | `PATCH /orders/:id/restore` | `page`, `limit`, `search` (ID), `status`, `orderType`, `tableId`, `customerId`, `employeeId` | `id`, `orderType`, `status`, `createdAt`, `deletedAt` |
| Ingredients | `GET /inventory/ingredients/deleted` | `PATCH /inventory/ingredients/:id/restore` | `page`, `limit`, `search` (name) | `id`, `name`, unit ID/name/abbreviation, `deletedAt` |
| Suppliers | `GET /inventory/suppliers/deleted` | `PATCH /inventory/suppliers/:id/restore` | `page`, `limit`, `search` (name) | `id`, `name`, `deletedAt` |

Inventory recovery discovery, like its existing restore operations, is limited
to `ADMIN` and `MANAGER`. Menu discovery uses each resource's existing restore
permission, also `ADMIN` and `MANAGER`.

Menu child discovery is scoped by its parent ID. Deleted variants and modifier
groups are discoverable only beneath an active menu item whose category is
active. Deleted modifiers are discoverable only beneath an active modifier
group and an active menu item/category. Restore the parent first when it is
deleted. Menu item discovery may be filtered by `categoryId`, including while
the category is deleted, so that the category can be restored first.

These endpoints do not change restoration behavior or eligibility rules.
Discovery never changes records. Existing active-list endpoints continue to
return active records only.
