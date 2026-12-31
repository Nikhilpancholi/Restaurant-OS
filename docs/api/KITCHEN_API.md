# Kitchen API

All endpoints are under `/api/v1/kitchen` and require a bearer access token.
`ADMIN`, `MANAGER`, and `CHEF` may read tickets and perform kitchen mutations.

## Ticket responses

`GET /api/v1/kitchen/tickets` returns `{ data: [...], pagination: {...} }` inside
the standard API response. `GET /api/v1/kitchen/tickets/:id` returns the ticket
under `data.ticket`.

Each ticket item retains its existing `status`, `notes`, timestamps, and
`orderItem` fields (`id`, `quantity`, `notes`, and `variant`). The
`orderItem.modifiers` array contains selected modifier records with `id`,
`modifierId`, the order-time `priceAdjustment`, and `modifier: { id, name }`.
These fields are loaded with the ticket items; clients do not need a separate
request per item.

## Active queue

The list is scoped to the active queue with or without a ticket `status` filter.
It excludes `SERVED` tickets and tickets whose related order is soft-deleted or
has status `SERVED`, `COMPLETED`, `PAID`, or `CANCELLED`. `READY` tickets remain
in the queue while their orders still await service.

Optional list filters include `page`, `limit`, ticket `status`, `orderType`,
`tableId`, and `ticketId`; they narrow results within the active queue.
`GET /api/v1/kitchen/tickets/:id` remains available for historical ticket
retrieval regardless of active-queue membership.

Kitchen status transitions remain `PENDING → PREPARING → READY`; the ticket
cannot become `READY` until all of its items are ready.
