# Inventory API

Inventory routes are under `/api/v1/inventory` and require a bearer access
token. All five application roles may read inventory. Mutations, including
recipe creation and restoration, require `ADMIN` or `MANAGER`. Deleted-record
discovery is restricted to the same `ADMIN` and `MANAGER` roles as restoration.

## Deleted ingredients and suppliers

- `GET /api/v1/inventory/ingredients/deleted?page=1&limit=20&search=...`
- `GET /api/v1/inventory/suppliers/deleted?page=1&limit=20&search=...`

Both routes return only soft-deleted records with the standard inventory
`data.meta` pagination. Ingredient results include the name and unit reference,
but omit cost and stock data. Supplier results include only the ID and name,
omitting contact details. Use the returned IDs with the existing ingredient or
supplier `PATCH /:id/restore` routes.

## Recipes

### List active recipes

`GET /api/v1/inventory/recipes?page=1&limit=20&search=...`

Returns active recipes in `data.data` with pagination in `data.meta`.

### Discover deleted recipes

`GET /api/v1/inventory/recipes/deleted?page=1&limit=20&search=...`

Returns only soft-deleted recipes, using the same paginated response shape.
Authorized inventory readers can use each result’s `id` to request restoration.

### Restore a recipe

`PATCH /api/v1/inventory/recipes/:id/restore`

No request body is required. A successful `200` response contains the restored
record in `data.recipe`, including its retained recipe items. The operation
clears the recipe’s `deletedAt` only.

- `404`: recipe ID does not exist.
- `409`: recipe is already active, its menu item is deleted, or one or more
  retained ingredients are deleted.
- `403`: caller is not an `ADMIN` or `MANAGER`.

Restore the menu item and every linked ingredient through their supported
workflows before retrying an ineligible recipe. Restoration does not recreate
recipe-item rows that were previously removed.

### Unique menu-item rule

`menuItemId` remains unique across active and deleted recipes. Creating a recipe
for a menu item with a soft-deleted recipe returns `409` with guidance to restore
the existing recipe instead.

Recipe deletion soft-deletes the recipe record and leaves its current
`RecipeItem` rows intact. Recipe-item rows have no soft-delete field; updating a
recipe replaces them by hard-deleting the old rows. Restoration therefore
preserves the currently retained items and never attempts to revive removed
ingredient links.
