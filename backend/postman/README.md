# Restaurant OS V1 for Postman

The reference covers all 124 method and path pairs in backend commit `5f483d6`. Folders 01–10 contain one request per route. Folder 11 contains five intentional failures. Folders 12–16 reuse routes in 47 ordered steps with independent assertions. Saved responses are synthetic examples with selected fields. Token values are blank.

## Start locally

1. Import `Restaurant-OS-V1.postman_collection.json` and `Local.postman_environment.json` into a Postman client that supports `pm.execution.skipRequest()`. Keep collection scripts and the cookie jar enabled. Select **Local** and verify `http://localhost:5000/api/v1`. Use a disposable backend with synthetic data.
2. Send **01 Health → API health**. Expect HTTP 200 and a connected database. Health runs a database read.
3. Set `loginEmail` and `loginPassword` as private local values. Open **02 Authentication → Login** and click **Send**. Check **Current employee**. The collection inherits Bearer `{{accessToken}}` except for health, login, refresh, logout and explicit negative cases.
4. Send **Refresh** to rotate the session. Postman sends the HttpOnly `refresh_token` cookie on the same host under `/api/v1`. Login and refresh replace the environment token. Keep the JSON body and headers. Do not add a manual Cookie header or copy refresh tokens between hosts.
5. Send **Logout** to end the session. Success clears the cookie and local access token. Clear credentials and any separate `cashierToken` when finished. Never share populated environments, console logs or saved live responses.

## Sending safely

- Scripts reject unrecognized targets and missing inputs. A skipped request has no HTTP result. Check the Postman Console for the reason. Clients that omit collection scripts, generated cURL commands and copied requests bypass these safeguards.
- Click **Send** directly for authentication, GET and ordinary POST/PATCH requests in either environment. Check the active environment, body and target IDs first. **Do not run the whole collection.** Ordinary writes, including payments and stock changes, execute without confirmation.
- For DELETE, set `confirmDelete` to the exact target ID. Unit deletion is permanent. To void an invoice manually, set `confirmVoid` to the exact value of `invoiceId`. Review the reason first.
- Confirmations are consumed before sending, even if the server rejects the operation. Clear unused confirmations after skipped requests. Keep `allowWorkflow` empty outside a folder run. Avoid parallel runs and data overrides. Runner changes may be discarded after a run, so check and clear the original values.
- Import `Staging.postman_environment.json` separately. The trusted staging URL is `https://restaurant-os-backend-production-7dd513ef.up.railway.app/api/v1`. The hostname contains “production”. Verify the deployment and database are approved for testing before sending anything. Use separate credentials and sessions per environment.
- Invoice reissue requires `BILLING_INVOICE_REISSUE_ENABLED=true` on the server and `confirmRecovery` set to `REISSUE` in Postman. The latter is a local approval only. A disabled server returns 404 for an authorized caller. Verify the flag **before** starting the recovery workflow to avoid leaving a voided invoice.

## Reference and data selection

| Folder | Routes | Starting point |
| --- | ---: | --- |
| 01 Health | 1 | Check connectivity |
| 02 Authentication | 4 | Login, refresh, logout and identity |
| 03 Customers | 7 | Create or select `customerId` |
| 04 Dining tables | 8 | Choose a unique `tableNumber` and available `tableId` for dine-in |
| 05 Employees | 6 | Set `roleName`, list assignable roles, then set private `newEmployeeEmail` and `newEmployeePassword` |
| 06 Menu | 37 | Create category → item → variant. Add modifier groups under an item and modifiers under a group |
| 07 Orders | 8 | Use `variantId` and any required modifier IDs. Update lines while pending |
| 08 Kitchen | 4 | List active tickets for the captured order, then update the ticket and its items |
| 09 Inventory | 38 | Use `unitId` → `ingredientId` for recipes and stock. Use `supplierId` for purchases |
| 10 Billing | 11 | Invoice a completed order. Check the summary before paying |

Each request documents the allowed roles and accepted fields. Enable optional filters in **Params**. Lists use `page` and `limit` (defaults 1 and 20, maximum limit 100). Employee and inventory lists return `data.meta`. Other paginated lists use `data.pagination`. Invoice rows are in `data.invoices`. Other paginated rows are in `data.data`.

Single-record responses update the corresponding environment ID. Login uses `authEmployeeId` separately from `employeeId`. Lists generally leave targets unchanged. Roles and discounts require unique exact matches on `roleName` and `discountName`. The ticket list matches `orderId` on the current page. The first line of a returned order, ticket or recipe supplies its item ID. Check the selected line before modifying it.

For the ten restricted deleted lists and the separate deleted recipe list, select the intended result explicitly, copy its ID to the matching variable and review dependencies before restoring. Deleted variants and groups require `menuItemId`. Deleted modifiers require `modifierGroupId`. Restore parents first. Only ADMIN and MANAGER may restore records. Deleted recipe discovery also allows ordinary inventory readers.

For a manual payment, set `paymentAmount` to a positive decimal string within `amountDue`. Set `paymentKey` once per payment and retain it for identical retries. Re-read the summary after payment. Reissue keeps `invoiceId` on the predecessor and stores `replacementInvoiceId` separately. Select the successor explicitly for later operations. To apply a discount on creation or reissue, add both `discountId` and `discountReason` to the JSON. Omitting both on reissue means no discount.

## Folder runner

Log in as ADMIN or MANAGER first. For every scenario except inventory, select an available, positive-price `variantId` with no mandatory modifiers and an active parent. Use a test kitchen with fewer than 100 pending takeaway tickets. Billing and recovery require a valid tax configuration. Set `allowWorkflow` to one value below and run **only that folder**, in order, once, with no data file. The first request consumes the approval. Later steps require the preceding assertion to pass. IDs and payment keys stay local to the run.

| Folder | Approval | Expected result |
| --- | --- | --- |
| 12 Order | `order` | Create a takeaway, replace the quantity and verify COMPLETED |
| 13 Kitchen | `kitchen` | Locate the new ticket, start preparation and verify READY on both ticket and order |
| 14 Billing | `billing` | Complete a fresh order, pay its exact balance, replay the payment and verify one payment, zero due and PAID |
| 15 Inventory | `inventory` | Create unit, ingredient and supplier, receive 100 units, use 4.5 and verify 95.5 remaining and two movements |
| 16 Recovery | `recovery` | Before starting, set `confirmVoid` to `VOID` and `confirmRecovery` to `REISSUE`. The run voids its own fresh invoice, expects 409 on ordinary recreation, then verifies both lineage links, unchanged tax rate and zero discount |

Runs create persistent records. They have no automatic cleanup or cross-request rollback. Inspect responses after an interruption before starting another run. Never retry an uncertain payment with a fresh key.

**11 Negative checks** covers missing authentication (401), invalid page and date range (400), zero payment (400) and cashier reissue (403). The last two need a disposable `invoiceId`. Supply a unique `paymentKey` for the zero payment. For the role check supply a separate CASHIER access token in `cashierToken` and set `confirmRecovery` to `REISSUE`. The backend checks the caller’s role before checking the feature flag.
