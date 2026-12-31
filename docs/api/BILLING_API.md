# Billing API V1

This document describes the Billing routes currently mounted by the backend. The API prefix is `/api/v1`; the examples use relative URLs and assume the application origin is supplied by the frontend.

## Shared conventions

### Authentication and roles

Every Billing endpoint requires an active authenticated employee and an access token:

```http
Authorization: Bearer <accessToken>
```

The Billing router authenticates all routes before dispatching them.
For authenticated requests, route validation runs before service-level role checks; a malformed request may therefore receive `400` before a role-based `403`.

| Operation | Allowed roles |
|---|---|
| List, read, generate invoices; create/read payments | `ADMIN`, `MANAGER`, `CASHIER` |
| List, apply, change, or clear discounts | `ADMIN`, `MANAGER` |
| Void an invoice | `ADMIN`, `MANAGER` |
| Reissue a void invoice | `ADMIN`, `MANAGER` |
| Any Billing access | `WAITER` and `CHEF` are forbidden |

`PATCH /billing/:id` only accepts discount-related fields, and therefore is effectively restricted to `ADMIN` and `MANAGER`.

### Headers and response envelope

Send `Content-Type: application/json` with `POST` and `PATCH` requests. No Billing endpoint requires a special idempotency header; payment idempotency is supplied in the JSON body.

Successful responses use:

```json
{
  "success": true,
  "message": "Endpoint-specific success message",
  "data": {}
}
```

Errors use:

```json
{
  "success": false,
  "message": "Validation failed",
  "errors": [
    {
      "field": "body.amount",
      "message": "Amount must be greater than 0"
    }
  ]
}
```

`errors` is included for validation errors. Other application errors have `success` and `message` only. Unexpected Billing errors return `500` with `"Internal server error"`; stack traces and database error details are not sent to clients.

Authentication failures return `401` (`"Invalid email or password"`). Authenticated employees without access return `403` (`"Forbidden"`), except discount authorization failures, which return `"Only ADMIN and MANAGER can apply discounts"`.

### Invoice response object

Endpoints returning an invoice use the same object structure below. Monetary Prisma Decimal values serialize as strings; their serialized form may omit trailing zeroes. `taxableAmount` and each item's `lineTotal` are computed response fields. The `payments` collection does not expose the idempotency key.

```json
{
  "id": "cmj7bill0000001",
  "orderId": "cmj7order0000001",
  "replacesInvoiceId": null,
  "replacementInvoiceId": null,
  "discountId": "cmj7discount000001",
  "taxId": "cmj7tax0000001",
  "invoiceNumber": "INV-20261217-A1B2C3D4E5F6",
  "status": "OPEN",
  "subtotal": "60",
  "taxAmount": "5.4",
  "discountAmount": "6",
  "totalAmount": "59.4",
  "amountPaid": "0",
  "amountDue": "59.4",
  "changeAmount": "0",
  "discountReason": "Loyalty promotion",
  "taxRate": "10",
  "createdById": "cmj7employee000001",
  "voidedById": null,
  "voidedAt": null,
  "voidReason": null,
  "createdAt": "2026-12-17T10:15:30.000Z",
  "updatedAt": "2026-12-17T10:15:30.000Z",
  "taxableAmount": "54",
  "items": [
    {
      "id": "cmj7invoiceitem0001",
      "orderItemId": "cmj7orderitem000001",
      "variantId": "cmj7variant000001",
      "itemName": "Margherita Pizza",
      "variantName": "Large",
      "quantity": 2,
      "unitPrice": "30",
      "modifierAmount": "5",
      "lineSubtotal": "60",
      "lineTotal": "60"
    }
  ],
  "payments": []
}
```

The item price on the order already includes modifier adjustments. `modifierAmount` is an additional snapshot field, not an amount to add to `unitPrice` or `lineSubtotal`. The implementation calculates the line total as `unitPrice × quantity`; the response also exposes this as `lineTotal`.

### Monetary and status rules

- Send payment `amount` as a positive decimal **string** with at most two decimal places. JSON numbers are not accepted by the payment validator.
- Invoice statuses are `OPEN`, `PARTIALLY_PAID`, `PAID`, and `VOID`.
- Positive-total invoices start `OPEN`. A payment smaller than the outstanding amount results in `PARTIALLY_PAID`. Paying the exact remaining balance results in `PAID`.
- `amountDue` is the current outstanding balance. On payment, the service updates `amountPaid` and calculates `amountDue = totalAmount - amountPaid`. Payments above the current balance are rejected. The linked order's status is set to `PAID` when its invoice becomes fully paid.
- The invoice subtotal is the sum of each order item's stored price times quantity. A `PERCENTAGE` discount is calculated from subtotal and a `FLAT` discount subtracts its configured amount. Both are rounded to two decimal places. Taxable amount is `subtotal - discountAmount`. Initial invoices use the single active tax rate or zero if none is active. Replacements use the predecessor's stored rate, including zero. Tax is rounded to two decimal places and added to the taxable amount. There is no service charge.
- The invoice transition path is `OPEN` to `PARTIALLY_PAID` or `PAID`, then `PARTIALLY_PAID` to `PAID`; an `OPEN` invoice can instead be voided. `PAID` and `PARTIALLY_PAID` invoices cannot be voided, and the API does not expose arbitrary invoice-status updates.
- Payments are append-only through the exposed API. There is no payment update, delete, or refund endpoint.
- There is no Billing endpoint for creating or editing tax/discount configuration. Invoice generation uses active tax and discount records already present in the database.

### Zero-total settlement

When the final calculated total equals exactly zero, `POST /billing` returns
`201` with a `PAID` invoice. An authorized discount update to an unpaid `OPEN`
invoice through `PATCH /billing/:id` also returns `PAID` with HTTP `200` if the
recalculated total is zero. Examples include a zero-priced order, a 100%
discount and a flat discount equal to the subtotal. Even one cent due keeps
the invoice open.

The invoice and order become `PAID` in the same transaction. These fields
appear in `data.invoice` for a zero-total settlement:

```json
{
  "status": "PAID",
  "totalAmount": "0",
  "amountPaid": "0",
  "amountDue": "0",
  "changeAmount": "0",
  "payments": []
}
```

No payment is created. Skip payment collection when the returned status is
`PAID`. A zero payment still returns `400`. Further payments, edits and voids
on a settled invoice return `409` for otherwise valid, authorized requests.
An update cannot settle an invoice with prior payment records or a nonzero
`amountPaid`. Existing invoices are not changed by reading them.

### Dining-table release

The transaction that settles the invoice checks table availability for both zero-total settlement and final payment. The order must be `DINE_IN`, the table must still exist, be undeleted and `OCCUPIED`, and there must be no other undeleted order on it whose status is anything other than `PAID` or `CANCELLED`. If another such order exists, the table remains occupied. Partial payment does not release the table. `TAKEAWAY` and `DELIVERY` orders do not release tables.

## Endpoints

### 1. Generate an invoice

**`POST /api/v1/billing`**

Requires authentication. Roles: `ADMIN`, `MANAGER`, `CASHIER`; applying a discount additionally requires `ADMIN` or `MANAGER`.

Headers:

```http
Authorization: Bearer <accessToken>
Content-Type: application/json
```

Request body:

```json
{
  "orderId": "cmj7order0000001",
  "discountId": "cmj7discount000001",
  "discountReason": "Loyalty promotion"
}
```

`discountId` and `discountReason` are optional as a pair. `orderId` and IDs are trimmed non-empty strings; discount reason is trimmed, non-empty, and at most 191 characters. Unknown body properties are rejected.

Success: **`201 Created`**. The response has `success: true`, `message: "Invoice created successfully"`, and `data.invoice` containing the complete [Invoice response object](#invoice-response-object). For a newly generated invoice, `payments` is empty and `items` contains the order snapshots.

Possible errors:

| Status | Conditions |
|---|---|
| `400` | Invalid body; discount ID without a reason; reason without a discount |
| `401` | Missing/invalid access token or inactive employee |
| `403` | Unsupported role; CASHIER attempted to apply a discount |
| `404` | Order not found; discount not found or inactive |
| `409` | Order is not `COMPLETED`, any invoice history exists (including `VOID`), the discount is invalid or excessive, or the active tax configuration is invalid |
| `503` | Could not allocate a unique invoice number after collision retries |
| `500` | Unexpected server error |

The server generates the invoice number and calculates totals from stored order item prices and quantities. It rejects client-supplied prices and totals.

`POST /billing` creates the first invoice only. Once any invoice exists for an order, even if every invoice is `VOID`, ordinary creation returns `409` for ADMIN, MANAGER and CASHIER. This applies even when recovery is disabled. Only an authorized [reissue](#9-reissue-a-void-invoice) can create a replacement. Creation and reissue lock the same order before checking history. An order may have multiple historical invoices and at most one non-void invoice.

### 2. List invoices

**`GET /api/v1/billing`**

Requires authentication. Roles: `ADMIN`, `MANAGER`, `CASHIER`.

Headers:

```http
Authorization: Bearer <accessToken>
```

There is no request body. Supported query parameters:

| Parameter | Type | Default / behavior |
|---|---|---|
| `page` | integer | Defaults to `1`; minimum `1` |
| `limit` | integer | Defaults to `20`; range `1`–`100` |
| `status` | enum | `OPEN`, `PARTIALLY_PAID`, `PAID`, `VOID` |
| `orderType` | enum | `DINE_IN`, `TAKEAWAY`, `DELIVERY` |
| `orderId` | string | Exact order ID |
| `invoiceNumber` | string | Substring match |
| `from` | date string | Inclusive `createdAt` lower bound |
| `to` | date string | Inclusive `createdAt` upper bound |

`from` must be on or before `to` when both are supplied. Query properties not listed above are rejected.

Example:

```http
GET /api/v1/billing?status=OPEN&orderType=DINE_IN&page=1&limit=20&from=2026-12-01T00%3A00%3A00.000Z
```

Success: **`200 OK`**

```json
{
  "success": true,
  "message": "Invoices fetched successfully",
  "data": {
    "invoices": [],
    "pagination": {
      "page": 1,
      "limit": 20,
      "total": 0,
      "totalPages": 0
    }
  }
}
```

Each entry in `data.invoices` has the exact Invoice response object structure above. Results are ordered newest first by `createdAt`.

Possible errors: `400` for invalid/unknown query parameters or an invalid date range; `401` for authentication failures; `403` for unsupported roles; `500` for unexpected server errors.

### 3. Get an invoice by ID

**`GET /api/v1/billing/:id`**

Requires authentication. Roles: `ADMIN`, `MANAGER`, `CASHIER`.

Headers: `Authorization: Bearer <accessToken>`. No request body or query parameters are accepted.

Example:

```http
GET /api/v1/billing/cmj7bill0000001
```

Success: **`200 OK`**. The response has `success: true`, `message: "Invoice fetched successfully"`, and `data.invoice` containing the complete Invoice response object above, including item snapshots and payment records.

Possible errors: `400` for an empty/invalid ID or unexpected query/body fields; `401` for authentication failures; `403` for unsupported roles; `404` when the invoice does not exist; `500` for unexpected server errors.

### 4. Get an invoice by order ID

**`GET /api/v1/billing/order/:orderId`**

Requires authentication. Roles: `ADMIN`, `MANAGER`, `CASHIER`.

Headers: `Authorization: Bearer <accessToken>`. No request body or query parameters are accepted.

Example:

```http
GET /api/v1/billing/order/cmj7order0000001
```

Success: **`200 OK`**. The response has `success: true`, `message: "Invoice fetched successfully"`, and `data.invoice` containing the complete Invoice response object above.

When a non-void invoice exists, it is returned. Otherwise the response is the
latest void invoice that has not been replaced.

Possible errors: `400` for an empty/invalid order ID or unexpected query/body fields; `401` for authentication failures; `403` for unsupported roles; `404` when no invoice exists for that order; `500` for unexpected server errors.

### 5. Get an invoice summary

**`GET /api/v1/billing/:id/summary`**

Requires authentication. Roles: `ADMIN`, `MANAGER`, `CASHIER`.

Headers: `Authorization: Bearer <accessToken>`. No request body or query parameters are accepted.

Success: **`200 OK`**

```json
{
  "success": true,
  "message": "Invoice summary fetched successfully",
  "data": {
    "summary": {
      "invoiceId": "cmj7bill0000001",
      "invoiceNumber": "INV-20261217-A1B2C3D4E5F6",
      "replacesInvoiceId": null,
      "replacementInvoiceId": null,
      "status": "PARTIALLY_PAID",
      "subtotal": "60",
      "discountAmount": "6",
      "taxableAmount": "54",
      "taxAmount": "5.4",
      "totalAmount": "59.4",
      "paidAmount": "20",
      "outstandingAmount": "39.4"
    }
  }
}
```

Possible errors: `400` for an empty/invalid ID or unexpected query/body fields; `401` for authentication failures; `403` for unsupported roles; `404` when the invoice does not exist; `500` for unexpected server errors.

The summary exposes `paidAmount` and `outstandingAmount`; the full invoice object uses `amountPaid` and `amountDue` for those values.

### 6. Record a payment

**`POST /api/v1/billing/:id/payments`**

Requires authentication. Roles: `ADMIN`, `MANAGER`, `CASHIER`.

Headers:

```http
Authorization: Bearer <accessToken>
Content-Type: application/json
```

Request body:

```json
{
  "amount": "20.00",
  "method": "CASH",
  "idempotencyKey": "register-7-payment-20261217-001",
  "reference": "Till receipt 1042"
}
```

`amount` must be a positive decimal string with at most two fractional digits. `method` is one of `CASH`, `CARD`, `UPI`, `WALLET`. `idempotencyKey` is required, trimmed, non-empty, and at most 191 characters. `reference` is optional or `null`, trimmed, and at most 191 characters. Unknown body properties are rejected.

Success: **`201 Created`**

```json
{
  "success": true,
  "message": "Payment recorded successfully",
  "data": {
    "payment": {
      "id": "cmj7payment000001",
      "invoiceId": "cmj7bill0000001",
      "amount": "20",
      "method": "CASH",
      "status": "COMPLETED",
      "paidAt": "2026-12-17T10:20:00.000Z",
      "recordedById": "cmj7employee000001",
      "reference": "Till receipt 1042",
      "createdAt": "2026-12-17T10:20:00.000Z"
    }
  }
}
```

Possible errors:

| Status | Conditions |
|---|---|
| `400` | Invalid body; amount is zero or not a positive decimal string; more than two decimal places; invalid method; missing/oversized idempotency key |
| `401` | Authentication failure |
| `403` | Unsupported role |
| `404` | Invoice not found |
| `409` | Amount exceeds outstanding balance; invoice is `PAID` or `VOID`; idempotency key was reused with a different invoice, amount, method, or reference |
| `500` | Unexpected server error |

An identical retry using the same idempotency key and payment details returns the existing payment, still with HTTP `201`; it does not create a second payment. The key is unique across payments, not scoped to one invoice.

Payment creation, invoice balance/status updates, order status updates, and any table release happen in one transaction. The response is the payment record; fetch the invoice summary or details to refresh the current balance/status.

### 7. Get payment history

**`GET /api/v1/billing/:id/payments`**

Requires authentication. Roles: `ADMIN`, `MANAGER`, `CASHIER`.

Headers: `Authorization: Bearer <accessToken>`. No request body or query parameters are accepted.

Success: **`200 OK`**

```json
{
  "success": true,
  "message": "Payment history fetched successfully",
  "data": {
    "payments": [
      {
        "id": "cmj7payment000001",
        "invoiceId": "cmj7bill0000001",
        "amount": "20",
        "method": "CASH",
        "status": "COMPLETED",
        "paidAt": "2026-12-17T10:20:00.000Z",
        "recordedById": "cmj7employee000001",
        "reference": "Till receipt 1042",
        "createdAt": "2026-12-17T10:20:00.000Z"
      }
    ]
  }
}
```

The payment fields are the same as the `data.payment` object from payment creation. Entries are ordered oldest first. The idempotency key is not returned.

Possible errors: `400` for an empty/invalid invoice ID or unexpected query/body fields; `401` for authentication failures; `403` for unsupported roles; `404` when the invoice does not exist; `500` for unexpected server errors.

### 8. Void an invoice

**`POST /api/v1/billing/:id/void`**

Requires authentication. Roles: `ADMIN`, `MANAGER` only.

Headers:

```http
Authorization: Bearer <accessToken>
Content-Type: application/json
```

Request body:

```json
{
  "reason": "Invoice created for the wrong order"
}
```

`reason` is required, trimmed, non-empty, and at most 191 characters. No other body fields are accepted.

Success: **`200 OK`**. The response has `success: true`, `message: "Invoice voided successfully"`, and `data.invoice` containing the complete Invoice response object above, with `status: "VOID"` and the voiding fields populated.

Possible errors: `400` for invalid/missing reason or ID; `401` for authentication failures; `403` for CASHIER or other unsupported roles; `404` when the invoice does not exist; `409` unless the invoice is `OPEN`; `500` for unexpected server errors.

Only an `OPEN` invoice can be voided. `PARTIALLY_PAID` and `PAID` invoices cannot be voided. Voiding does not release a dining table.

### 9. Reissue a void invoice

**`POST /api/v1/billing/:id/reissue`**

Requires authentication. Roles: `ADMIN`, `MANAGER` only. This endpoint is
disabled by default. Enable it only for an approved staging window by setting
the backend environment variable `BILLING_INVOICE_REISSUE_ENABLED=true`.
Only the exact values `true` and `false` are accepted; the default is `false`.
This flag affects invoice reissue only.

Headers:

```http
Authorization: Bearer <accessToken>
Content-Type: application/json
```

Request body:

```json
{
  "recoveryReason": "Corrected the original billing entry",
  "discountId": "cmj7discount000001",
  "discountReason": "Approved service recovery"
}
```

`recoveryReason` is required, trimmed, non-empty, and at most 191 characters.
The example above explicitly selects a discount. Send both `discountId` and
`discountReason` to apply the current configured value of an eligible discount,
even when choosing the same ID again. The server validates eligibility at reissue.
It rejects client-supplied amounts, tax fields, order IDs and unknown properties.

For a replacement without a discount, send only the required recovery reason.

```json
{ "recoveryReason": "Corrected the original billing entry" }
```

The replacement has `discountId: null`, `discountReason: null` and
`discountAmount: "0"`. The previous discount can be expired, inactive or deleted
because omission skips that lookup. The original invoice keeps its financial
snapshot. The server records the recovery reason in the transactional
`INVOICE_REISSUED` audit event.

Success: **`201 Created`** with
`message: "Invoice reissued successfully"` and `data.invoice` containing the
complete Invoice response object. `replacesInvoiceId` identifies the void
predecessor; `replacementInvoiceId` is `null` on the new invoice. The
predecessor's subsequent read exposes the new invoice ID in
`replacementInvoiceId`.

The service accepts only the latest unreplaced `VOID` invoice for a
`COMPLETED` order. The predecessor must have no payment records or paid
amount, no successor, and no current non-void invoice may exist for its
order. Existing replacement ancestry must be acyclic and remain on the same
order. The original invoice and its financial snapshot are retained. The new
invoice gets a new number, snapshots the order items, and retains the
predecessor's stored tax ID/rate; a later discount edit to a replacement
continues using that same tax snapshot. A zero-total replacement settles the
order and releases a dine-in table under the existing settlement rules.

Possible errors: `400` for invalid recovery/discount input or unexpected
fields; `401` for authentication failures; `403` for CASHIER, WAITER, CHEF,
or other unsupported roles; `404` when the feature is disabled, the invoice is
missing or the selected discount is missing, inactive or deleted; `409` when
the predecessor/order is ineligible or already replaced, the discount is
expired, premature, invalid or excessive, or the tax rate is invalid; `500` for unexpected
server errors.

### 10. Update an open invoice discount (additional implemented route)

**`PATCH /api/v1/billing/:id`**

This route is present in the implementation even though it is not part of the requested primary endpoint list. It changes discount-related fields only.

Requires authentication. Roles: `ADMIN`, `MANAGER` only in practice.

Headers:

```http
Authorization: Bearer <accessToken>
Content-Type: application/json
```

At least one field is required:

```json
{
  "discountId": null
}
```

Fields:

- `discountId`: optional non-empty string or `null`. Use `null` to clear the discount.
- `discountReason`: optional non-empty string or `null`, max 191 characters.

Success: **`200 OK`**. The response has `success: true`, `message: "Invoice updated successfully"`, and `data.invoice` containing the complete Invoice response object above with recalculated monetary fields.

Possible errors: `400` for an empty body, invalid fields, or a resulting discount without a reason; `401` for authentication failures; `403` for CASHIER or other unsupported roles; `404` when the invoice or selected discount is unavailable; `409` unless the invoice is `OPEN`, or when discount/tax configuration is invalid; `500` for unexpected server errors.

The service recalculates totals using the current discount configuration. Initial invoices use the current active tax configuration. Replacements retain the original tax ID and rate during discount edits. Send a reason only with a discount. No status field is accepted here.

### 11. List eligible discounts

`GET /billing/discounts` requires an ADMIN or MANAGER bearer token. Send no
query parameters or request body. The response is sorted by name, then ID.

```json
{
  "success": true,
  "message": "Discounts fetched successfully",
  "data": {
    "discounts": [
      { "id": "example-flat", "name": "Lunch", "type": "FLAT", "value": "12.5" },
      { "id": "example-percent", "name": "Weekend", "type": "PERCENTAGE", "value": "10" }
    ]
  }
}
```

A successful request returns `200` with an empty array if nothing qualifies.
Values are decimal strings. Only active, non-deleted discounts within their
inclusive validity window appear. A null start or end leaves that side unbounded.
Flat amounts must be nonnegative and percentages must be between 0 and 100 inclusive.

Use the selected `id` as `discountId` and supply a `discountReason` on invoice creation
or update. The lookup has no order context. Billing rechecks eligibility and rejects
discounts exceeding the invoice subtotal when applying them.

Unexpected parameters return `400`, missing or invalid authentication returns
`401`, and other authenticated roles including CASHIER receive `403`.

## Frontend integration

### Create an invoice

```ts
const response = await fetch("/api/v1/billing", {
  method: "POST",
  headers: {
    Authorization: `Bearer ${accessToken}`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({ orderId }),
});

const result = await response.json();
if (!response.ok) {
  throw new Error(result.message);
}

const invoice = result.data.invoice;
const needsPayment = invoice.status !== "PAID";
```

### Record or retry a payment

Generate one idempotency key per intended payment and persist/reuse it if retrying that same request after a timeout. Do not generate a new key for a network retry. Keep amounts as strings:

```ts
const paymentRequest = {
  amount: "20.00",
  method: "UPI",
  idempotencyKey: crypto.randomUUID(),
  reference: "UPI transaction 981204",
};

const response = await fetch(`/api/v1/billing/${invoiceId}/payments`, {
  method: "POST",
  headers: {
    Authorization: `Bearer ${accessToken}`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify(paymentRequest),
});

const result = await response.json();
if (!response.ok) {
  // A 409 may mean an overpayment, invalid invoice state, or conflicting key reuse.
  throw new Error(result.message);
}

// Refresh canonical invoice totals/status after every successful or replayed payment.
const summaryResponse = await fetch(`/api/v1/billing/${invoiceId}/summary`, {
  headers: { Authorization: `Bearer ${accessToken}` },
});
const summary = await summaryResponse.json();
```

## Not implemented

- Billing routes to create/update tax or discount configuration.
- Payment edit, delete, refund, or reversal routes.
- An endpoint to arbitrarily change invoice status.
- Pagination or filtering for payment history.
- Client-supplied prices, tax rates, discount values, or invoice totals.
- Service charges.

The backend does implement the additional `PATCH /billing/:id` discount-edit route documented above.
