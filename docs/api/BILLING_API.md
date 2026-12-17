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
| Apply, change, or clear a discount | `ADMIN`, `MANAGER` |
| Void an invoice | `ADMIN`, `MANAGER` |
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
- New invoices start `OPEN`. A payment smaller than the outstanding amount results in `PARTIALLY_PAID`; paying the exact remaining balance results in `PAID`.
- `amountDue` is the current outstanding balance. On payment, the service updates `amountPaid` and calculates `amountDue = totalAmount - amountPaid`. Payments above the current balance are rejected. The linked order's status is set to `PAID` when its invoice becomes fully paid.
- The invoice subtotal is the sum of each order item's stored price times quantity. A `PERCENTAGE` discount is calculated from subtotal; a `FLAT` discount subtracts its configured amount. Both are rounded to two decimal places. Taxable amount is `subtotal - discountAmount`; tax is calculated from taxable amount using the single active tax rate and rounded to two decimal places; total is taxable amount plus tax. With no active tax, tax is zero. There is no service charge.
- The invoice transition path is `OPEN` to `PARTIALLY_PAID` or `PAID`, then `PARTIALLY_PAID` to `PAID`; an `OPEN` invoice can instead be voided. `PAID` and `PARTIALLY_PAID` invoices cannot be voided, and the API does not expose arbitrary invoice-status updates.
- Payments are append-only through the exposed API. There is no payment update, delete, or refund endpoint.
- There is no Billing endpoint for creating or editing tax/discount configuration. Invoice generation uses active tax and discount records already present in the database.

### Dining-table release

A table is considered for release only in the same transaction that records the payment which makes an invoice `PAID`. The order must be `DINE_IN`, the table must still exist, be undeleted and `OCCUPIED`, and there must be no other undeleted order on it whose status is anything other than `PAID` or `CANCELLED`. If another such order exists, the table remains occupied. Partial payment does not release the table. `TAKEAWAY` and `DELIVERY` payments do not release tables.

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
| `409` | Order is not `COMPLETED`; an invoice already exists; discount is not currently valid, invalid, or exceeds subtotal; multiple active tax records; invalid active tax rate |
| `503` | Could not allocate a unique invoice number after collision retries |
| `500` | Unexpected server error |

An invoice is generated from server-side order item prices and quantities. Client-supplied prices or totals are not accepted. The invoice number is generated by the server. Invoice generation is atomic and an order may have only one invoice.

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

### 9. Update an open invoice discount (additional implemented route)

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

The service recalculates totals using the current active discount/tax configuration. A `discountReason` supplied by itself when the invoice has no discount is accepted by validation but is ignored by the service; frontends should send a reason only with a discount. No status field is accepted here.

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
