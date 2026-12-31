# Order API

All endpoints are under `/api/v1/orders` and require a bearer access token.
Order permissions and lifecycle transitions are enforced by the service.

## List orders

`GET /api/v1/orders`

Optional query filters include `page`, `limit`, `status`, `orderType`, `tableId`,
`customerId`, and `employeeId`. The `status` filter accepts `PENDING`, `ACCEPTED`,
`PREPARING`, `READY`, `SERVED`, `COMPLETED`, `CANCELLED`, and `PAID`.

`PAID` is a list-filter value only; it is not a manually assignable order status.

## Discover deleted orders

`GET /api/v1/orders/deleted?page=1&limit=20`

Requires `ADMIN` or `MANAGER`, matching the existing order restore permission.
Optional filters are `search` (order ID), `status`, `orderType`, `tableId`,
`customerId`, and `employeeId`. Results include only soft-deleted orders and
return an identifying summary without customer/employee details, line items,
or financial amounts. Use the returned `id` with the existing
`PATCH /api/v1/orders/:id/restore` route.

## Update order status

`PATCH /api/v1/orders/:id/status`

The request body contains a permitted next status, for example:

```json
{
  "status": "COMPLETED"
}
```

`PAID` is not accepted by this endpoint. Billing sets an order to `PAID` after
the linked invoice is fully settled.

## Dine-in table release

Cancelling or soft-deleting a dine-in order releases its occupied table only
when no other undeleted order on that table has an active status. Historical
`PAID` and `CANCELLED` orders do not keep the table occupied; another active
order does. Billing follows the same rule after final payment.
