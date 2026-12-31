# Railway Staging Demo Data and API Testing Guide

This guide populates the existing Railway staging database through the
implemented REST APIs and uses the same requests to exercise application
workflows. It does not reset or clean up data. Run the population workflow once;
the API does not make these multi-request fixtures idempotent.

## 1. Environment and Postman setup

Set `baseUrl` in a local Postman Environment using the approved staging
service hostname. Verify the deployment and database target before writing
demo data. Never use a production host.

```text
https://<approved-staging-host>/api/v1
```

The checked-in collection currently defaults `baseUrl` to
`http://localhost:5000/api/v1`; override it in a local Postman Environment.
The repository has a Postman **collection** with collection variables, not a
separate checked-in Postman Environment. Do not save credentials in the
collection or export a populated local environment.

Set `loginEmail` and `loginPassword` locally for **Login**. For **Create Employee**,
set `newEmployeeEmail` and `newEmployeePassword` for the intended demo employee.
Keep passwords in local secret variables.

### Existing collection variables

These are the variables already declared in
[Restaurant-OS.postman_collection.json](../../backend/postman/Restaurant-OS.postman_collection.json).
Several hold only the most recently captured ID; add the numbered aliases in
the next table to your local Postman Environment to retain a larger dataset.

| Existing variables |
|---|
| `baseUrl`, `accessToken`, `refreshToken`, `employeeId`, `customerId`, `tableId`, `menuCategoryId`, `menuItemId`, `variantId`, `modifierGroupId`, `modifierId`, `orderId`, `kitchenTicketId`, `kitchenTicketItemId`, `roleId`, `unitId`, `ingredientId`, `supplierId`, `recipeId`, `purchaseOrderId`, `invoiceId`, `invoiceNumber`, `paymentId`, `paymentIdempotencyKey`, `paidAmount`, `remainingAmount`, `invoiceTotal`, `invoiceStatus`, `discountId`, `flatDiscountId`, `taxId`, `taxRate`, `scenarioOrderId`, `scenarioInvoiceId`, `scenarioInvoiceNumber`, `scenarioInvoiceTotal`, `pendingOrderId`, `waiterToken`, `cashierToken`, `orderStatus`, `tableStatus`, `invalidToken` |

### Local Environment aliases to add

Use the exact names shown below. The per-record aliases prevent later requests
from accidentally referring to the last-created record of a type.

| Variables | Captured value |
|---|---|
| `managerToken`, `waiterToken`, `chefToken`, `cashierToken` | Role-specific login `data.accessToken`; `waiterToken` and `cashierToken` already exist in the collection |
| `roleAdminId`, `roleManagerId`, `roleWaiterId`, `roleChefId`, `roleCashierId` | Match each role name to its ID in `data.roles` from Phase 0 |
| `demoManagerId`, `demoWaiterId`, `demoChefId`, `demoCashierId` | `data.employee.id` |
| `customer01Id`-`customer15Id`; `table01Id`-`table12Id` | `data.customer.id`; `data.table.id` |
| `category01Id`-`category07Id`; `menuItem01Id`-`menuItem32Id`; `variant01Id`-`variant50Id` | Corresponding `data.category.id`, `data.item.id`, `data.variant.id` |
| `modifierGroup01Id`-`modifierGroup08Id`; `modifier01Id`-`modifier16Id` | Corresponding `data.modifierGroup.id`, `data.modifier.id` |
| `unitKgId`, `unitGramId`, `unitLitreId`, `unitMlId`, `unitPieceId` | `data.unit.id` |
| `ingredient01Id`-`ingredient22Id`; `supplier01Id`-`supplier04Id`; `recipe01Id`-`recipe08Id` | Corresponding `data.ingredient.id`, `data.supplier.id`, `data.recipe.id` |
| `purchaseOrder01Id`-`purchaseOrder04Id` | `data.purchaseOrder.id` |
| `orderDinePaidId`, `orderDinePartialId`, `orderTakeawayOpenId`, `orderTakeawayPendingId` | `data.order.id` |
| `ticketDinePaidId`, `ticketDinePartialId`, `ticketTakeawayOpenId`, `ticketTakeawayPendingId` | Matching kitchen ticket ID, found by matching `ticket.orderId` |
| `ticketItem01Id`-`ticketItemNNId` | `data.ticket.items[].id` |
| `invoiceDinePaidId`, `invoiceDinePartialId`, `invoiceTakeawayOpenId` | `data.invoice.id` |
| `paidAmount`, `remainingAmount`, `invoiceTotal`, `invoiceStatus`, `invoiceNumber`, `paymentId`, `paymentIdempotencyKey` | Values from payment/invoice responses; these names already exist in the collection |
| `replacementInvoiceId`, `replacementInvoiceNumber` | Replacement response after a void-and-reissue workflow |
| `reissueWithDiscount` | Postman recovery selector. Default `false` omits both discount fields. Set to `true` to apply `discountId` with a new reason. |
| `demoManagerPassword`, `demoWaiterPassword`, `demoChefPassword`, `demoCashierPassword` | Four distinct strong employee passwords, stored as local secret variables only |

### Authentication and headers

1. Use the already provisioned administrator account to `POST
   {{baseUrl}}/auth/login` with `Content-Type: application/json` and body
   `{"email":"<admin email>","password":"<admin password>"}`. Do not put its
   real credentials in this document, the collection, or a shared export.
2. The response is HTTP `200`; the access token is `data.accessToken` and the
   employee is `data.employee`. The refresh token is delivered in an
   HttpOnly `refresh_token` cookie. The collection's Login test script stores
   the access token and employee ID; keep the cookie jar enabled for refresh
   and logout.
3. Authenticated requests use `Authorization: Bearer {{accessToken}}` (or the
   appropriate role token) and JSON writes additionally use
   `Content-Type: application/json`. The collection's login sends JSON;
   this also satisfies the API's no-Origin browser-origin rule for non-browser
   clients. Do not add an untrusted `Origin` header.
4. After creating a record, capture its ID from the response paths shown in
   the phase tables. Use the corresponding alias in dependent request URLs or
   JSON bodies. Creation responses use the common
   `{"success":true,"message":"Success","data":{}}` envelope.
5. Use the Admin token for employee provisioning and the Manager token for
   menu/inventory master-data writes. Use Waiter for customer/order/table
   workflows, Chef for kitchen transitions, and Cashier for payment
   recording. Re-login after creating employees and save each access token
   separately; a login replaces the collection's generic `accessToken`.

### Controlled invoice recovery

`POST /billing/:id/reissue` is disabled by default. A staging operator must
explicitly set the backend variable `BILLING_INVOICE_REISSUE_ENABLED=true`
for an approved test window; its only accepted values are `true` and `false`.
This is a server-side switch, not a Postman variable. If the endpoint returns
`404` because it is disabled, stop and request operator approval rather than
trying alternate routes or direct database changes.

## 2. API permissions and workflow constraints

| Module / operation | Allowed roles |
|---|---|
| Employee create/list/update | `ADMIN`, `MANAGER`; manager cannot manage an `ADMIN` |
| Customer read/create/update | `ADMIN`, `MANAGER`, `WAITER`, `CASHIER`; delete/restore only Admin/Manager |
| Dining table read/status | All five roles; create/update/delete/restore Admin/Manager; status changes also Waiter/Chef |
| Menu read | All five roles; create/update/delete/restore Admin/Manager; item/modifier availability may also be changed by Waiter/Chef |
| Order read | All five roles; create Admin/Manager/Waiter/Cashier; edits Admin/Manager/Waiter |
| Billing reissue | `ADMIN`, `MANAGER`; additionally requires the server-side feature flag |
| Kitchen list/read/update | `ADMIN`, `MANAGER`, `CHEF` |
| Inventory read | All five roles; any inventory write Admin/Manager only |
| Billing read/create invoice/payment | `ADMIN`, `MANAGER`, `CASHIER`; discount changes and void only Admin/Manager |

An order is created `PENDING`. Dine-in orders require an `AVAILABLE` table and
occupy it in the same transaction. Item `price` is set by the server from
variant price plus selected modifier adjustments; the client cannot send
prices. A dine-in order must progress `PENDING → ACCEPTED → PREPARING → READY
→ SERVED → COMPLETED`. Kitchen actions synchronize the first part of that
flow. Billing alone transitions a fully paid order to `PAID`.

Each order creates its kitchen ticket automatically. Kitchen API transitions
are `PENDING → PREPARING → READY`; a ticket cannot be marked ready before every
ticket item is ready. The current kitchen service does not expose a
`SERVED`-ticket transition, so a completed order's ticket can remain `READY`.

Ordinary creation requires a `COMPLETED` order without invoice history.
Recovery can add a linked replacement after voiding. Only one non-void
invoice may exist per order. Payments must be positive decimal strings with at most
two fractional digits and cannot exceed `amountDue`. A final payment releases
an occupied dine-in table only when no other active order remains on it.
Inventory is not automatically consumed by orders or recipes.

## 3. Phase 0 — Preflight and role IDs

- [ ] Confirm the active Postman Environment has the exact Railway `baseUrl`.
- [ ] Keep the existing administrator login secure; verify `GET
  {{baseUrl}}/auth/me` with `Authorization: Bearer {{accessToken}}` (HTTP
  `200`, `data.employee.role.name` is `ADMIN`).
- [ ] Run **Employees > List Assignable Roles** with the Admin token
  (`GET {{baseUrl}}/employees/assignable-roles`, expected `200`).
  Match ADMIN, MANAGER, WAITER, CHEF and CASHIER by `name` in `data.roles`.
  Save each `id` in the corresponding local role variable above.
  A Manager token omits ADMIN. If a required role is absent for Admin,
  verify staging provisioning before creating that employee.
- [ ] Prepare four distinct strong employee passwords as local Postman secret
  variables. Do not use the administrator password for demo employees.
- [ ] Verify no population requests have already created these demo records.
  This is a manual one-time guide: uniqueness conflicts return `409`; do not
  delete/reset staging data to rerun it.

Every population `POST` below uses JSON headers and the role stated in its
phase. GET verifications use only the Authorization header. Bodies are
individual valid request bodies; make one request per row.

## 4. Phase 1 — Demo employees, customers, and tables

### Employees — 4 records

Create each with Admin. Endpoint `POST {{baseUrl}}/employees`, expected `201`,
response `data.employee` (`id`, `name`, `email`, `role`). Verify using
`GET {{baseUrl}}/employees/{{demo...Id}}` (`200`). The API hashes the supplied
password. Use the assignable role IDs saved in Phase 0.

| Capture | Request body |
|---|---|
| `demoManagerId` | `{"name":"Aarav Mehta","email":"aarav.manager@restaurantos.invalid","password":"{{demoManagerPassword}}","roleId":"{{roleManagerId}}","isActive":true}` |
| `demoWaiterId` | `{"name":"Kavya Nair","email":"kavya.waiter@restaurantos.invalid","password":"{{demoWaiterPassword}}","roleId":"{{roleWaiterId}}","isActive":true}` |
| `demoChefId` | `{"name":"Ishaan Kulkarni","email":"ishaan.chef@restaurantos.invalid","password":"{{demoChefPassword}}","roleId":"{{roleChefId}}","isActive":true}` |
| `demoCashierId` | `{"name":"Meera Iyer","email":"meera.cashier@restaurantos.invalid","password":"{{demoCashierPassword}}","roleId":"{{roleCashierId}}","isActive":true}` |

Login each new account at `POST {{baseUrl}}/auth/login` and capture its
`data.accessToken` as the matching role token. Expected `200`.

### Customers — 15 records

Create as Waiter. Endpoint `POST {{baseUrl}}/customers`, expected `201`,
capture `data.customer.id`, verify with `GET {{baseUrl}}/customers/{{customerNNId}}`
(`200`). Email addresses use the reserved `.invalid` domain; phone is omitted
so no real or routable customer data is introduced.

| Capture | Request body |
|---|---|
| `customer01Id` | `{"name":"Aditi Sharma","email":"aditi.sharma01@demo.restaurant.invalid"}` |
| `customer02Id` | `{"name":"Rohan Desai","email":"rohan.desai02@demo.restaurant.invalid"}` |
| `customer03Id` | `{"name":"Sana Khan","email":"sana.khan03@demo.restaurant.invalid"}` |
| `customer04Id` | `{"name":"Arjun Menon","email":"arjun.menon04@demo.restaurant.invalid"}` |
| `customer05Id` | `{"name":"Diya Patel","email":"diya.patel05@demo.restaurant.invalid"}` |
| `customer06Id` | `{"name":"Kabir Joshi","email":"kabir.joshi06@demo.restaurant.invalid"}` |
| `customer07Id` | `{"name":"Ananya Rao","email":"ananya.rao07@demo.restaurant.invalid"}` |
| `customer08Id` | `{"name":"Vivaan Shah","email":"vivaan.shah08@demo.restaurant.invalid"}` |
| `customer09Id` | `{"name":"Ira Mukherjee","email":"ira.mukherjee09@demo.restaurant.invalid"}` |
| `customer10Id` | `{"name":"Reyansh Gupta","email":"reyansh.gupta10@demo.restaurant.invalid"}` |
| `customer11Id` | `{"name":"Myra Thomas","email":"myra.thomas11@demo.restaurant.invalid"}` |
| `customer12Id` | `{"name":"Advik Reddy","email":"advik.reddy12@demo.restaurant.invalid"}` |
| `customer13Id` | `{"name":"Tara Bhat","email":"tara.bhat13@demo.restaurant.invalid"}` |
| `customer14Id` | `{"name":"Neil Fernandes","email":"neil.fernandes14@demo.restaurant.invalid"}` |
| `customer15Id` | `{"name":"Zoya Kapoor","email":"zoya.kapoor15@demo.restaurant.invalid"}` |

### Dining tables — 12 records

Create as Manager with `POST {{baseUrl}}/dining-tables`, expected `201`;
capture `data.table.id`, verify using
`GET {{baseUrl}}/dining-tables/{{tableNNId}}` (`200`). New tables start
`AVAILABLE`.

| Capture | Request body |
|---|---|
| `table01Id` | `{"tableNumber":"D-01","floor":"Ground","capacity":2}` |
| `table02Id` | `{"tableNumber":"D-02","floor":"Ground","capacity":2}` |
| `table03Id` | `{"tableNumber":"D-03","floor":"Ground","capacity":4}` |
| `table04Id` | `{"tableNumber":"D-04","floor":"Ground","capacity":4}` |
| `table05Id` | `{"tableNumber":"D-05","floor":"Ground","capacity":4}` |
| `table06Id` | `{"tableNumber":"D-06","floor":"Ground","capacity":6}` |
| `table07Id` | `{"tableNumber":"F-01","floor":"First","capacity":2}` |
| `table08Id` | `{"tableNumber":"F-02","floor":"First","capacity":4}` |
| `table09Id` | `{"tableNumber":"F-03","floor":"First","capacity":4}` |
| `table10Id` | `{"tableNumber":"F-04","floor":"First","capacity":6}` |
| `table11Id` | `{"tableNumber":"P-01","floor":"Patio","capacity":4}` |
| `table12Id` | `{"tableNumber":"P-02","floor":"Patio","capacity":6}` |

## 5. Phase 2 — Menu categories, items, variants, and modifiers

Create these as Manager. Categories use `POST {{baseUrl}}/menu/categories`
(`201`, `data.category.id`); verify `GET {{baseUrl}}/menu/categories/{{categoryNNId}}`
(`200`). Item bodies use `POST {{baseUrl}}/menu/items` (`201`,
`data.item.id`); verify `GET {{baseUrl}}/menu/items/{{menuItemNNId}}` (`200`).
All prices below are numeric INR amounts; the API stores monetary values as
decimals and does not accept a currency field.

### Categories — 7 records

| Capture | Request body |
|---|---|
| `category01Id` Starters | `{"name":"Demo Starters","description":"Chaat and vegetarian small plates","displayOrder":1,"isActive":true}` |
| `category02Id` Tandoor | `{"name":"Demo Tandoor","description":"Tandoori kebabs and grilled dishes","displayOrder":2,"isActive":true}` |
| `category03Id` Curries | `{"name":"Demo Curries","description":"North Indian vegetarian and chicken curries","displayOrder":3,"isActive":true}` |
| `category04Id` Rice | `{"name":"Demo Rice and Biryani","description":"Basmati rice and dum biryani","displayOrder":4,"isActive":true}` |
| `category05Id` Breads | `{"name":"Demo Breads","description":"Freshly baked Indian breads","displayOrder":5,"isActive":true}` |
| `category06Id` Desserts | `{"name":"Demo Desserts","description":"Classic Indian sweets","displayOrder":6,"isActive":true}` |
| `category07Id` Beverages | `{"name":"Demo Beverages","description":"Tea, coffee and chilled drinks","displayOrder":7,"isActive":true}` |

### Menu items — 32 records

Create one row per POST. Names are unique demo names. Each category reference
uses its captured alias.

| Capture | Endpoint category ID | Request body |
|---|---|---|
| `menuItem01Id` Samosa | `category01Id` | `{"categoryId":"{{category01Id}}","name":"Demo Punjabi Samosa","description":"Spiced potato and peas in crisp pastry","isAvailable":true}` |
| `menuItem02Id` Paneer Tikka | `category01Id` | `{"categoryId":"{{category01Id}}","name":"Demo Paneer Tikka","description":"Char-grilled paneer with peppers","isAvailable":true}` |
| `menuItem03Id` Dahi Puri | `category01Id` | `{"categoryId":"{{category01Id}}","name":"Demo Dahi Puri","description":"Crisp puri with yogurt and chutneys","isAvailable":true}` |
| `menuItem04Id` Hara Bhara Kebab | `category01Id` | `{"categoryId":"{{category01Id}}","name":"Demo Hara Bhara Kebab","description":"Spinach and green-pea patties","isAvailable":true}` |
| `menuItem05Id` Chicken 65 | `category01Id` | `{"categoryId":"{{category01Id}}","name":"Demo Chicken 65","description":"Crisp South Indian spiced chicken","isAvailable":true}` |
| `menuItem06Id` Tandoori Chicken | `category02Id` | `{"categoryId":"{{category02Id}}","name":"Demo Tandoori Chicken","description":"Yogurt-marinated clay-oven chicken","isAvailable":true}` |
| `menuItem07Id` Malai Broccoli | `category02Id` | `{"categoryId":"{{category02Id}}","name":"Demo Malai Broccoli","description":"Creamy char-grilled broccoli","isAvailable":true}` |
| `menuItem08Id` Chicken Seekh Kebab | `category02Id` | `{"categoryId":"{{category02Id}}","name":"Demo Chicken Seekh Kebab","description":"Minced chicken kebab with herbs","isAvailable":true}` |
| `menuItem09Id` Reshmi Kebab | `category02Id` | `{"categoryId":"{{category02Id}}","name":"Demo Reshmi Kebab","description":"Soft chicken kebab with cashew marinade","isAvailable":true}` |
| `menuItem10Id` Paneer Butter Masala | `category03Id` | `{"categoryId":"{{category03Id}}","name":"Demo Paneer Butter Masala","description":"Paneer in tomato and butter gravy","isAvailable":true}` |
| `menuItem11Id` Dal Tadka | `category03Id` | `{"categoryId":"{{category03Id}}","name":"Demo Dal Tadka","description":"Yellow lentils tempered with cumin","isAvailable":true}` |
| `menuItem12Id` Butter Chicken | `category03Id` | `{"categoryId":"{{category03Id}}","name":"Demo Butter Chicken","description":"Chicken in a mild tomato-butter sauce","isAvailable":true}` |
| `menuItem13Id` Chole Masala | `category03Id` | `{"categoryId":"{{category03Id}}","name":"Demo Chole Masala","description":"Chickpeas in Punjabi masala","isAvailable":true}` |
| `menuItem14Id` Palak Paneer | `category03Id` | `{"categoryId":"{{category03Id}}","name":"Demo Palak Paneer","description":"Paneer in spinach gravy","isAvailable":true}` |
| `menuItem15Id` Veg Biryani | `category04Id` | `{"categoryId":"{{category04Id}}","name":"Demo Vegetable Dum Biryani","description":"Layered basmati rice with vegetables","isAvailable":true}` |
| `menuItem16Id` Chicken Biryani | `category04Id` | `{"categoryId":"{{category04Id}}","name":"Demo Chicken Dum Biryani","description":"Layered chicken and basmati dum biryani","isAvailable":true}` |
| `menuItem17Id` Jeera Rice | `category04Id` | `{"categoryId":"{{category04Id}}","name":"Demo Jeera Rice","description":"Basmati rice tempered with cumin","isAvailable":true}` |
| `menuItem18Id` Peas Pulao | `category04Id` | `{"categoryId":"{{category04Id}}","name":"Demo Matar Pulao","description":"Fragrant rice with green peas","isAvailable":true}` |
| `menuItem19Id` Butter Naan | `category05Id` | `{"categoryId":"{{category05Id}}","name":"Demo Butter Naan","description":"Tandoor-baked leavened bread","isAvailable":true}` |
| `menuItem20Id` Garlic Naan | `category05Id` | `{"categoryId":"{{category05Id}}","name":"Demo Garlic Naan","description":"Naan topped with garlic and coriander","isAvailable":true}` |
| `menuItem21Id` Tandoori Roti | `category05Id` | `{"categoryId":"{{category05Id}}","name":"Demo Tandoori Roti","description":"Whole-wheat tandoor bread","isAvailable":true}` |
| `menuItem22Id` Laccha Paratha | `category05Id` | `{"categoryId":"{{category05Id}}","name":"Demo Laccha Paratha","description":"Layered whole-wheat paratha","isAvailable":true}` |
| `menuItem23Id` Gulab Jamun | `category06Id` | `{"categoryId":"{{category06Id}}","name":"Demo Gulab Jamun","description":"Milk-solid dumplings in cardamom syrup","isAvailable":true}` |
| `menuItem24Id` Rasmalai | `category06Id` | `{"categoryId":"{{category06Id}}","name":"Demo Rasmalai","description":"Soft chenna in saffron milk","isAvailable":true}` |
| `menuItem25Id` Kulfi | `category06Id` | `{"categoryId":"{{category06Id}}","name":"Demo Malai Kulfi","description":"Traditional slow-set cream kulfi","isAvailable":true}` |
| `menuItem26Id` Gajar Halwa | `category06Id` | `{"categoryId":"{{category06Id}}","name":"Demo Gajar Halwa","description":"Carrot pudding with nuts","isAvailable":true}` |
| `menuItem27Id` Masala Chai | `category07Id` | `{"categoryId":"{{category07Id}}","name":"Demo Masala Chai","description":"Indian spiced milk tea","isAvailable":true}` |
| `menuItem28Id` Mango Lassi | `category07Id` | `{"categoryId":"{{category07Id}}","name":"Demo Mango Lassi","description":"Yogurt drink blended with mango","isAvailable":true}` |
| `menuItem29Id` Sweet Lime Soda | `category07Id` | `{"categoryId":"{{category07Id}}","name":"Demo Sweet Lime Soda","description":"Fresh lime and sparkling soda","isAvailable":true}` |
| `menuItem30Id` Filter Coffee | `category07Id` | `{"categoryId":"{{category07Id}}","name":"Demo South Indian Filter Coffee","description":"Filter coffee with steamed milk","isAvailable":true}` |
| `menuItem31Id` Fresh Lime Soda | `category07Id` | `{"categoryId":"{{category07Id}}","name":"Demo Salted Lime Soda","description":"Fresh lime with soda and a pinch of salt","isAvailable":true}` |
| `menuItem32Id` Mineral Water | `category07Id` | `{"categoryId":"{{category07Id}}","name":"Demo Bottled Water","description":"Packaged drinking water","isAvailable":true}` |

### Menu variants — 50 records

Create each row at `POST {{baseUrl}}/menu/items/{{menuItemNNId}}/variants`
as Manager. Expected `201`, response `data.variant.id`; verify with
`GET {{baseUrl}}/menu/variants/{{variantNNId}}` (`200`). Create the
`isDefault:true` row first for each item. The extra rows are distinct names
under that item.

| Capture | Item | Request body |
|---|---|---|
| `variant01Id` | 01 | `{"name":"2 Pieces","price":89,"isDefault":true}` |
| `variant02Id` | 02 | `{"name":"Half Portion","price":329,"isDefault":true}` |
| `variant03Id` | 03 | `{"name":"Half Portion","price":289,"isDefault":true}` |
| `variant04Id` | 03 | `{"name":"Full Portion","price":549,"isDefault":false}` |
| `variant05Id` | 04 | `{"name":"6 Pieces","price":249,"isDefault":true}` |
| `variant06Id` | 05 | `{"name":"Regular","price":299,"isDefault":true}` |
| `variant07Id` | 05 | `{"name":"Large","price":449,"isDefault":false}` |
| `variant08Id` | 06 | `{"name":"Half","price":399,"isDefault":true}` |
| `variant09Id` | 06 | `{"name":"Full","price":699,"isDefault":false}` |
| `variant10Id` | 07 | `{"name":"Regular","price":279,"isDefault":true}` |
| `variant11Id` | 08 | `{"name":"5 Pieces","price":359,"isDefault":true}` |
| `variant12Id` | 08 | `{"name":"8 Pieces","price":499,"isDefault":false}` |
| `variant13Id` | 09 | `{"name":"Regular","price":379,"isDefault":true}` |
| `variant14Id` | 10 | `{"name":"Half","price":299,"isDefault":true}` |
| `variant15Id` | 10 | `{"name":"Full","price":499,"isDefault":false}` |
| `variant16Id` | 11 | `{"name":"Half","price":159,"isDefault":true}` |
| `variant17Id` | 11 | `{"name":"Full","price":259,"isDefault":false}` |
| `variant18Id` | 12 | `{"name":"Half","price":329,"isDefault":true}` |
| `variant19Id` | 12 | `{"name":"Full","price":549,"isDefault":false}` |
| `variant20Id` | 13 | `{"name":"Half","price":179,"isDefault":true}` |
| `variant21Id` | 13 | `{"name":"Full","price":289,"isDefault":false}` |
| `variant22Id` | 14 | `{"name":"Half","price":279,"isDefault":true}` |
| `variant23Id` | 14 | `{"name":"Full","price":449,"isDefault":false}` |
| `variant24Id` | 15 | `{"name":"Regular","price":329,"isDefault":true}` |
| `variant25Id` | 16 | `{"name":"Regular","price":399,"isDefault":true}` |
| `variant26Id` | 16 | `{"name":"Family","price":749,"isDefault":false}` |
| `variant27Id` | 17 | `{"name":"Regular","price":199,"isDefault":true}` |
| `variant28Id` | 18 | `{"name":"Regular","price":249,"isDefault":true}` |
| `variant29Id` | 19 | `{"name":"Plain","price":59,"isDefault":true}` |
| `variant30Id` | 19 | `{"name":"Butter","price":69,"isDefault":false}` |
| `variant31Id` | 20 | `{"name":"Regular","price":89,"isDefault":true}` |
| `variant32Id` | 20 | `{"name":"Cheese Garlic","price":129,"isDefault":false}` |
| `variant33Id` | 21 | `{"name":"Regular","price":39,"isDefault":true}` |
| `variant34Id` | 22 | `{"name":"Regular","price":79,"isDefault":true}` |
| `variant35Id` | 23 | `{"name":"2 Pieces","price":99,"isDefault":true}` |
| `variant36Id` | 24 | `{"name":"2 Pieces","price":129,"isDefault":true}` |
| `variant37Id` | 25 | `{"name":"Single Stick","price":89,"isDefault":true}` |
| `variant38Id` | 26 | `{"name":"Bowl","price":149,"isDefault":true}` |
| `variant39Id` | 27 | `{"name":"Cup","price":49,"isDefault":true}` |
| `variant40Id` | 27 | `{"name":"Kulhad","price":69,"isDefault":false}` |
| `variant41Id` | 28 | `{"name":"Glass 300 ml","price":119,"isDefault":true}` |
| `variant42Id` | 28 | `{"name":"Large 500 ml","price":179,"isDefault":false}` |
| `variant43Id` | 29 | `{"name":"Glass 300 ml","price":89,"isDefault":true}` |
| `variant44Id` | 29 | `{"name":"Large 500 ml","price":129,"isDefault":false}` |
| `variant45Id` | 30 | `{"name":"Cup","price":59,"isDefault":true}` |
| `variant46Id` | 30 | `{"name":"Strong","price":69,"isDefault":false}` |
| `variant47Id` | 31 | `{"name":"Glass 300 ml","price":79,"isDefault":true}` |
| `variant48Id` | 31 | `{"name":"Large 500 ml","price":119,"isDefault":false}` |
| `variant49Id` | 32 | `{"name":"Bottle 500 ml","price":30,"isDefault":true}` |
| `variant50Id` | 32 | `{"name":"Bottle 1 L","price":50,"isDefault":false}` |

### Modifier groups — 8 records

Create at `POST {{baseUrl}}/menu/items/{{menuItemNNId}}/modifier-groups`
as Manager. Expected `201`, response `data.modifierGroup.id`; verify with
`GET {{baseUrl}}/menu/modifier-groups/{{modifierGroupNNId}}` (`200`).
Groups are optional and have `minSelect:0` so every menu item remains orderable
without a selection.

| Capture | Item | Request body |
|---|---|---|
| `modifierGroup01Id` | 02 Paneer Tikka | `{"name":"Demo Paneer Tikka Add-ons","isRequired":false,"minSelect":0,"maxSelect":2}` |
| `modifierGroup02Id` | 06 Tandoori Chicken | `{"name":"Demo Tandoori Accompaniments","isRequired":false,"minSelect":0,"maxSelect":2}` |
| `modifierGroup03Id` | 10 Paneer Butter Masala | `{"name":"Demo Curry Add-ons","isRequired":false,"minSelect":0,"maxSelect":1}` |
| `modifierGroup04Id` | 16 Chicken Biryani | `{"name":"Demo Biryani Add-ons","isRequired":false,"minSelect":0,"maxSelect":2}` |
| `modifierGroup05Id` | 19 Butter Naan | `{"name":"Demo Naan Add-ons","isRequired":false,"minSelect":0,"maxSelect":1}` |
| `modifierGroup06Id` | 28 Mango Lassi | `{"name":"Demo Lassi Add-ons","isRequired":false,"minSelect":0,"maxSelect":1}` |
| `modifierGroup07Id` | 27 Masala Chai | `{"name":"Demo Chai Sweetness","isRequired":false,"minSelect":0,"maxSelect":1}` |
| `modifierGroup08Id` | 05 Chicken 65 | `{"name":"Demo Chicken 65 Spice","isRequired":false,"minSelect":0,"maxSelect":1}` |

### Modifiers — 16 records

Create at `POST {{baseUrl}}/menu/modifier-groups/{{modifierGroupNNId}}/modifiers`
as Manager. Expected `201`, response `data.modifier.id`; verify with
`GET {{baseUrl}}/menu/modifiers/{{modifierNNId}}` (`200`).

| Capture | Group | Request body |
|---|---|---|
| `modifier01Id` | 01 | `{"name":"Extra Paneer","priceAdjustment":60,"isAvailable":true}` |
| `modifier02Id` | 01 | `{"name":"Mint Chutney","priceAdjustment":20,"isAvailable":true}` |
| `modifier03Id` | 02 | `{"name":"Extra Mint Chutney","priceAdjustment":20,"isAvailable":true}` |
| `modifier04Id` | 02 | `{"name":"Extra Salad","priceAdjustment":30,"isAvailable":true}` |
| `modifier05Id` | 03 | `{"name":"Extra Butter","priceAdjustment":35,"isAvailable":true}` |
| `modifier06Id` | 03 | `{"name":"Extra Gravy","priceAdjustment":50,"isAvailable":true}` |
| `modifier07Id` | 04 | `{"name":"Raita","priceAdjustment":25,"isAvailable":true}` |
| `modifier08Id` | 04 | `{"name":"Boiled Egg","priceAdjustment":20,"isAvailable":true}` |
| `modifier09Id` | 05 | `{"name":"Extra Butter","priceAdjustment":15,"isAvailable":true}` |
| `modifier10Id` | 05 | `{"name":"Cheese","priceAdjustment":30,"isAvailable":true}` |
| `modifier11Id` | 06 | `{"name":"No Added Sugar","priceAdjustment":0,"isAvailable":true}` |
| `modifier12Id` | 06 | `{"name":"Extra Mango","priceAdjustment":35,"isAvailable":true}` |
| `modifier13Id` | 07 | `{"name":"Less Sugar","priceAdjustment":0,"isAvailable":true}` |
| `modifier14Id` | 07 | `{"name":"Extra Ginger","priceAdjustment":0,"isAvailable":true}` |
| `modifier15Id` | 08 | `{"name":"Mild Spice","priceAdjustment":0,"isAvailable":true}` |
| `modifier16Id` | 08 | `{"name":"Extra Spicy","priceAdjustment":0,"isAvailable":true}` |

## 6. Phase 3 — Inventory units, ingredients, suppliers, recipes, and receiving

Use Manager for all writes. Inventory read operations are available to all
roles; inventory writes are restricted to Admin/Manager.

### Units — 5 records

`POST {{baseUrl}}/inventory/units`, expected `201`, response `data.unit.id`;
verify `GET {{baseUrl}}/inventory/units/{{unit...Id}}` (`200`).

| Capture | Request body |
|---|---|
| `unitKgId` | `{"name":"Kilogram","abbreviation":"kg"}` |
| `unitGramId` | `{"name":"Gram","abbreviation":"g"}` |
| `unitLitreId` | `{"name":"Litre","abbreviation":"L"}` |
| `unitMlId` | `{"name":"Millilitre","abbreviation":"mL"}` |
| `unitPieceId` | `{"name":"Piece","abbreviation":"pc"}` |

Names and abbreviations are unique. Check `GET
{{baseUrl}}/inventory/units?page=1&limit=100` first; reuse matching existing
unit IDs instead of attempting duplicate creation. These are display units
only; the API does not convert between kg/g or litre/ml.

### Ingredients — 22 records

`POST {{baseUrl}}/inventory/ingredients`, expected `201`, response
`data.ingredient.id`; verify `GET {{baseUrl}}/inventory/ingredients/{{ingredientNNId}}`
(`200`). Values are positive INR unit-cost examples; `reorderLevel` and
`costPerUnit` use the ingredient's selected unit.

| Capture | Request body |
|---|---|
| `ingredient01Id` | `{"name":"Demo Basmati Rice","unitId":"{{unitKgId}}","reorderLevel":8,"costPerUnit":145}` |
| `ingredient02Id` | `{"name":"Demo Paneer","unitId":"{{unitKgId}}","reorderLevel":5,"costPerUnit":360}` |
| `ingredient03Id` | `{"name":"Demo Chicken","unitId":"{{unitKgId}}","reorderLevel":8,"costPerUnit":280}` |
| `ingredient04Id` | `{"name":"Demo Potatoes","unitId":"{{unitKgId}}","reorderLevel":10,"costPerUnit":32}` |
| `ingredient05Id` | `{"name":"Demo Onions","unitId":"{{unitKgId}}","reorderLevel":8,"costPerUnit":38}` |
| `ingredient06Id` | `{"name":"Demo Tomatoes","unitId":"{{unitKgId}}","reorderLevel":6,"costPerUnit":42}` |
| `ingredient07Id` | `{"name":"Demo Spinach","unitId":"{{unitKgId}}","reorderLevel":3,"costPerUnit":55}` |
| `ingredient08Id` | `{"name":"Demo Green Peas","unitId":"{{unitKgId}}","reorderLevel":3,"costPerUnit":110}` |
| `ingredient09Id` | `{"name":"Demo Wheat Flour","unitId":"{{unitKgId}}","reorderLevel":10,"costPerUnit":42}` |
| `ingredient10Id` | `{"name":"Demo Chickpeas","unitId":"{{unitKgId}}","reorderLevel":6,"costPerUnit":95}` |
| `ingredient11Id` | `{"name":"Demo Cooking Oil","unitId":"{{unitLitreId}}","reorderLevel":5,"costPerUnit":155}` |
| `ingredient12Id` | `{"name":"Demo Milk","unitId":"{{unitLitreId}}","reorderLevel":8,"costPerUnit":68}` |
| `ingredient13Id` | `{"name":"Demo Yogurt","unitId":"{{unitKgId}}","reorderLevel":5,"costPerUnit":90}` |
| `ingredient14Id` | `{"name":"Demo Butter","unitId":"{{unitKgId}}","reorderLevel":3,"costPerUnit":520}` |
| `ingredient15Id` | `{"name":"Demo Cream","unitId":"{{unitLitreId}}","reorderLevel":3,"costPerUnit":245}` |
| `ingredient16Id` | `{"name":"Demo Ginger","unitId":"{{unitKgId}}","reorderLevel":2,"costPerUnit":120}` |
| `ingredient17Id` | `{"name":"Demo Garlic","unitId":"{{unitKgId}}","reorderLevel":2,"costPerUnit":150}` |
| `ingredient18Id` | `{"name":"Demo Biryani Masala","unitId":"{{unitKgId}}","reorderLevel":1,"costPerUnit":480}` |
| `ingredient19Id` | `{"name":"Demo Cumin Seeds","unitId":"{{unitKgId}}","reorderLevel":1,"costPerUnit":390}` |
| `ingredient20Id` | `{"name":"Demo Sugar","unitId":"{{unitKgId}}","reorderLevel":4,"costPerUnit":48}` |
| `ingredient21Id` | `{"name":"Demo Saffron Milk Mix","unitId":"{{unitLitreId}}","reorderLevel":2,"costPerUnit":180}` |
| `ingredient22Id` | `{"name":"Demo Lemons","unitId":"{{unitPieceId}}","reorderLevel":30,"costPerUnit":5}` |

### Suppliers — 4 records

`POST {{baseUrl}}/inventory/suppliers`, expected `201`, response
`data.supplier.id`; verify `GET {{baseUrl}}/inventory/suppliers/{{supplierNNId}}`
(`200`). All contact details are fictional and non-routable.

| Capture | Request body |
|---|---|
| `supplier01Id` | `{"name":"Demo Deccan Produce Co","contactPerson":"Nisha Demo","email":"orders01@supplier.invalid","address":"Demo Market, Hyderabad, Telangana"}` |
| `supplier02Id` | `{"name":"Demo Western Dairy Supply","contactPerson":"Kiran Demo","email":"orders02@supplier.invalid","address":"Demo Industrial Estate, Pune, Maharashtra"}` |
| `supplier03Id` | `{"name":"Demo North Grain Traders","contactPerson":"Aman Demo","email":"orders03@supplier.invalid","address":"Demo Wholesale Mandi, Jaipur, Rajasthan"}` |
| `supplier04Id` | `{"name":"Demo Spice Route Foods","contactPerson":"Leela Demo","email":"orders04@supplier.invalid","address":"Demo Trade Centre, Kochi, Kerala"}` |

### Recipes — 8 records

`POST {{baseUrl}}/inventory/recipes`, expected `201`, response
`data.recipe.id`; verify `GET {{baseUrl}}/inventory/recipes/{{recipeNNId}}`
(`200`). Each recipe belongs to one menu item (`menuItemId` is unique in the
schema), has positive quantities, and has no duplicate ingredient in its
items. These recipe quantities are documentation examples, not a stock
consumption rule: order placement does not deduct these amounts.

| Capture | Request body |
|---|---|
| `recipe01Id` | `{"menuItemId":"{{menuItem02Id}}","name":"Demo Paneer Tikka Recipe","yieldQuantity":1,"items":[{"ingredientId":"{{ingredient02Id}}","quantityRequired":0.2},{"ingredientId":"{{ingredient13Id}}","quantityRequired":0.08},{"ingredientId":"{{ingredient16Id}}","quantityRequired":0.01}]}` |
| `recipe02Id` | `{"menuItemId":"{{menuItem06Id}}","name":"Demo Tandoori Chicken Recipe","yieldQuantity":1,"items":[{"ingredientId":"{{ingredient03Id}}","quantityRequired":0.5},{"ingredientId":"{{ingredient13Id}}","quantityRequired":0.1},{"ingredientId":"{{ingredient18Id}}","quantityRequired":0.02}]}` |
| `recipe03Id` | `{"menuItemId":"{{menuItem10Id}}","name":"Demo Paneer Butter Masala Recipe","yieldQuantity":1,"items":[{"ingredientId":"{{ingredient02Id}}","quantityRequired":0.25},{"ingredientId":"{{ingredient06Id}}","quantityRequired":0.2},{"ingredientId":"{{ingredient14Id}}","quantityRequired":0.03},{"ingredientId":"{{ingredient15Id}}","quantityRequired":0.05}]}` |
| `recipe04Id` | `{"menuItemId":"{{menuItem11Id}}","name":"Demo Dal Tadka Recipe","yieldQuantity":1,"items":[{"ingredientId":"{{ingredient19Id}}","quantityRequired":0.01},{"ingredientId":"{{ingredient14Id}}","quantityRequired":0.02},{"ingredientId":"{{ingredient16Id}}","quantityRequired":0.01}]}` |
| `recipe05Id` | `{"menuItemId":"{{menuItem12Id}}","name":"Demo Butter Chicken Recipe","yieldQuantity":1,"items":[{"ingredientId":"{{ingredient03Id}}","quantityRequired":0.3},{"ingredientId":"{{ingredient06Id}}","quantityRequired":0.15},{"ingredientId":"{{ingredient15Id}}","quantityRequired":0.04},{"ingredientId":"{{ingredient14Id}}","quantityRequired":0.02}]}` |
| `recipe06Id` | `{"menuItemId":"{{menuItem15Id}}","name":"Demo Vegetable Biryani Recipe","yieldQuantity":1,"items":[{"ingredientId":"{{ingredient01Id}}","quantityRequired":0.12},{"ingredientId":"{{ingredient04Id}}","quantityRequired":0.05},{"ingredientId":"{{ingredient08Id}}","quantityRequired":0.03},{"ingredientId":"{{ingredient18Id}}","quantityRequired":0.01}]}` |
| `recipe07Id` | `{"menuItemId":"{{menuItem16Id}}","name":"Demo Chicken Biryani Recipe","yieldQuantity":1,"items":[{"ingredientId":"{{ingredient01Id}}","quantityRequired":0.12},{"ingredientId":"{{ingredient03Id}}","quantityRequired":0.18},{"ingredientId":"{{ingredient05Id}}","quantityRequired":0.04},{"ingredientId":"{{ingredient18Id}}","quantityRequired":0.01}]}` |
| `recipe08Id` | `{"menuItemId":"{{menuItem20Id}}","name":"Demo Garlic Naan Recipe","yieldQuantity":1,"items":[{"ingredientId":"{{ingredient09Id}}","quantityRequired":0.1},{"ingredientId":"{{ingredient12Id}}","quantityRequired":0.04},{"ingredientId":"{{ingredient14Id}}","quantityRequired":0.01},{"ingredientId":"{{ingredient17Id}}","quantityRequired":0.01}]}` |

### Recipe recovery (optional)

Use Manager or Admin. Discover soft-deleted recipes with
`GET {{baseUrl}}/inventory/recipes/deleted?page=1&limit=20` (`200`); choose an
ID from `data.data[].id`. Restore it with
`PATCH {{baseUrl}}/inventory/recipes/{{recipeId}}/restore` (no body, `200`);
the restored record is returned as `data.recipe` with its retained items.
`404` means the recipe does not exist; `409` means it is already active or its
menu item or a linked ingredient is deleted. Restore those prerequisites first.
Creating another recipe for a menu item that already has a soft-deleted recipe
returns `409`; restore the existing recipe instead. Recipe-item rows removed by
a prior recipe update are not recoverable and are never recreated by restore.

### Purchase orders and stock — 4 orders

For each order, create with `POST {{baseUrl}}/inventory/purchase-orders`
(`201`, response `data.purchaseOrder.id`), transition `DRAFT → ORDERED` using
`PATCH {{baseUrl}}/inventory/purchase-orders/{{purchaseOrderNNId}}/status`
with `{"status":"ORDERED"}` (`200`), then receive it using
`POST {{baseUrl}}/inventory/purchase-orders/{{purchaseOrderNNId}}/receive`
(`200`). Verify the received purchase order with GET
`{{baseUrl}}/inventory/purchase-orders/{{purchaseOrderNNId}}`, and stock with
`GET {{baseUrl}}/inventory/stock/{{ingredientNNId}}`. Receipt creates stock and
`PURCHASE` transactions; do not also add the same opening quantity with a
stock adjustment.

| Capture | Create-purchase request body |
|---|---|
| `purchaseOrder01Id` | `{"supplierId":"{{supplier01Id}}","items":[{"ingredientId":"{{ingredient04Id}}","quantity":40,"unitPrice":32},{"ingredientId":"{{ingredient05Id}}","quantity":30,"unitPrice":38},{"ingredientId":"{{ingredient06Id}}","quantity":25,"unitPrice":42},{"ingredientId":"{{ingredient07Id}}","quantity":12,"unitPrice":55},{"ingredientId":"{{ingredient22Id}}","quantity":100,"unitPrice":5}]}` |
| `purchaseOrder02Id` | `{"supplierId":"{{supplier02Id}}","items":[{"ingredientId":"{{ingredient02Id}}","quantity":15,"unitPrice":360},{"ingredientId":"{{ingredient12Id}}","quantity":30,"unitPrice":68},{"ingredientId":"{{ingredient13Id}}","quantity":20,"unitPrice":90},{"ingredientId":"{{ingredient14Id}}","quantity":8,"unitPrice":520},{"ingredientId":"{{ingredient15Id}}","quantity":10,"unitPrice":245}]}` |
| `purchaseOrder03Id` | `{"supplierId":"{{supplier03Id}}","items":[{"ingredientId":"{{ingredient01Id}}","quantity":35,"unitPrice":145},{"ingredientId":"{{ingredient09Id}}","quantity":35,"unitPrice":42},{"ingredientId":"{{ingredient10Id}}","quantity":20,"unitPrice":95},{"ingredientId":"{{ingredient20Id}}","quantity":15,"unitPrice":48}]}` |
| `purchaseOrder04Id` | `{"supplierId":"{{supplier04Id}}","items":[{"ingredientId":"{{ingredient03Id}}","quantity":25,"unitPrice":280},{"ingredientId":"{{ingredient08Id}}","quantity":10,"unitPrice":110},{"ingredientId":"{{ingredient11Id}}","quantity":12,"unitPrice":155},{"ingredientId":"{{ingredient16Id}}","quantity":5,"unitPrice":120},{"ingredientId":"{{ingredient17Id}}","quantity":5,"unitPrice":150},{"ingredientId":"{{ingredient18Id}}","quantity":3,"unitPrice":480},{"ingredientId":"{{ingredient19Id}}","quantity":2,"unitPrice":390}]}` |

Stock adjustment, usage, and wastage are separately supported but are not
needed for opening inventory. If testing them, use
`POST /inventory/stock/{{ingredientId}}/adjustments` with
`{"quantity":5,"reason":"Demo opening count","notes":"Non-destructive positive adjustment"}`,
`POST /inventory/stock/{{ingredientId}}/usage` with
`{"quantity":1,"notes":"Manual inventory workflow test"}`, or
`POST /inventory/stock/{{ingredientId}}/wastage` with
`{"quantity":1,"reason":"Demo quality check","notes":"Small test quantity"}`.
These writes affect stock and should be tracked separately; negative adjustments
or usage/wastage beyond available quantity return an error and leave stock
unchanged.

## 7. Phase 4 — Order creation and table occupancy

Use Waiter. Create one order per row with `POST {{baseUrl}}/orders`
(expected `201`, response `data.order.id`). Verify with
`GET {{baseUrl}}/orders/{{order...Id}}` (`200`). The request body has no price
or employee fields; the API derives prices and employee from the token.

| Capture | Scenario | Request body |
|---|---|---|
| `orderDinePaidId` | Dine-in biryani for customer 01 at table 01; modifier adds ₹25 per unit | `{"orderType":"DINE_IN","tableId":"{{table01Id}}","customerId":"{{customer01Id}}","items":[{"variantId":"{{variant25Id}}","quantity":2,"modifierIds":["{{modifier07Id}}"],"notes":"Demo less-spicy request"}]}` |
| `orderDinePartialId` | Dine-in paneer meal for customer 02 at table 02 | `{"orderType":"DINE_IN","tableId":"{{table02Id}}","customerId":"{{customer02Id}}","items":[{"variantId":"{{variant02Id}}","quantity":2,"modifierIds":["{{modifier02Id}}"]},{"variantId":"{{variant29Id}}","quantity":2}]}` |
| `orderTakeawayOpenId` | Takeaway meal for customer 03 | `{"orderType":"TAKEAWAY","customerId":"{{customer03Id}}","items":[{"variantId":"{{variant15Id}}","quantity":1},{"variantId":"{{variant31Id}}","quantity":2}]}` |
| `orderTakeawayPendingId` | Pending takeaway order for customer 04 | `{"orderType":"TAKEAWAY","customerId":"{{customer04Id}}","items":[{"variantId":"{{variant24Id}}","quantity":1}]}` |

Expected side effect: tables 01 and 02 become `OCCUPIED`. Verify with
`GET {{baseUrl}}/dining-tables/{{table01Id}}` and `/dining-tables/{{table02Id}}`
(`200`, `data.table.status`). Takeaway orders must omit `tableId`.

## 8. Phase 5 — Kitchen and order completion

1. Login as Chef. Find tickets using
   `GET {{baseUrl}}/kitchen/tickets?limit=100` (HTTP `200`). The default active
   queue includes `PENDING`, `PREPARING`, and `READY` tickets, and excludes
   served/completed/paid/cancelled or soft-deleted orders.
   The list is `data.data`; each ticket contains `id`, `orderId`, `status`,
   `items`. Each `items[].orderItem` includes selected `modifiers` with the
   modifier name and stored price adjustment. Match its `orderId` with the
   captured order ID and save its ticket and item IDs. This match is essential;
   list order is not a reliable ID mapping.
2. For each order to complete, start its ticket with
   `PATCH {{baseUrl}}/kitchen/tickets/{{ticketId}}/status`, body
   `{"status":"PREPARING"}` (HTTP `200`). This marks its ticket items
   `PREPARING` and synchronizes the order through `ACCEPTED` to `PREPARING`.
3. For every ticket item, call
   `PATCH {{baseUrl}}/kitchen/tickets/{{ticketId}}/items/{{ticketItemId}}/status`
   with `{"status":"READY"}` (HTTP `200`). When the last item is ready, the
   service automatically marks the ticket and order `READY`. Verify using
   `GET {{baseUrl}}/kitchen/tickets/{{ticketId}}` (`200`).
4. Login as Waiter and progress each completed order with:
   - `PATCH {{baseUrl}}/orders/{{orderId}}/status`, body
     `{"status":"SERVED"}` (HTTP `200`)
   - then the same endpoint with `{"status":"COMPLETED"}` (HTTP `200`)
5. Keep `orderTakeawayPendingId` at `PENDING` to exercise the pending queue.
   Do not try to set `PAID` via the order endpoint; Billing controls that state.

Ticket IDs are not included in the order response. The kitchen list's
`data.data[].orderId` is the supported way to associate each automatically
created ticket with its order.

## 9. Phase 6 — Invoice, tax/discount prerequisites, and payments

### Invoice creation

Use Cashier (or Admin/Manager). Create invoices only for the three completed
orders. `POST {{baseUrl}}/billing` returns `201` with `data.invoice`; capture
its ID and invoice number. Verify using
`GET {{baseUrl}}/billing/{{invoiceId}}` (`200`) or
`GET {{baseUrl}}/billing/order/{{orderId}}` (`200`).

| Capture | Purpose | Request body |
|---|---|---|
| `invoiceDinePaidId` | Base tax calculation, no discount | `{"orderId":"{{orderDinePaidId}}"}` |
| `invoiceDinePartialId` | Partial-payment scenario | `{"orderId":"{{orderDinePartialId}}"}` |
| `invoiceTakeawayOpenId` | Leave invoice open for dashboard/API checks | `{"orderId":"{{orderTakeawayOpenId}}"}` |

Tax is applied automatically from configured active Tax records. The billing
service rejects invoice creation if more than one active tax exists. With no
active tax, tax is zero. Invoice subtotal comes from stored order item price
times quantity; modifier adjustments were already included in those prices.

### Discounted invoice

With an Admin or Manager token, run **Billing > Discount and Tax Handling >
List Eligible Discounts** (`GET {{baseUrl}}/billing/discounts`, expected `200`).
Select a record from `data.discounts` and save its `id` as `discountId`.
For the full Postman scenario, use a PERCENTAGE ID for `discountId` and a FLAT
ID for `flatDiscountId`. Check that the flat amount fits the order subtotal.
If no suitable discount is available, skip the affected scenario until configured.
Use this body for an additional completed order:

```json
{
  "orderId": "{{orderId}}",
  "discountId": "{{discountId}}",
  "discountReason": "Staging menu promotion"
}
```

Expected `201`, `data.invoice`; verify invoice totals with
`GET {{baseUrl}}/billing/{{invoiceId}}/summary` (`200`). Discount values must
be nonnegative; percentage discounts must not exceed 100%; a discount cannot
exceed subtotal; a reason is required. The service calculates taxable amount,
tax, discount, and total; never enter or assume client-side totals.

### Full and partial payments

Record payments as Cashier at `POST
{{baseUrl}}/billing/{{invoiceId}}/payments`. Use a positive amount string,
payment method `CASH`, `CARD`, `UPI`, or `WALLET`, and a unique
`idempotencyKey`. Expected `201`, `data.payment`; verify with
`GET {{baseUrl}}/billing/{{invoiceId}}/summary` and
`GET {{baseUrl}}/billing/{{invoiceId}}/payments` (both `200`).

For the full-payment scenario, first record a partial amount:

```json
{
  "amount": "100.00",
  "method": "UPI",
  "idempotencyKey": "demo-dine-paid-01",
  "reference": "Fictional staging payment A"
}
```

Use the created invoice ID in the URL. Then read its summary and set
`remainingAmount` to the exact `data.summary.outstandingAmount` value as a
decimal **string**. Record the balance:

```json
{
  "amount": "{{remainingAmount}}",
  "method": "CARD",
  "idempotencyKey": "demo-dine-paid-02",
  "reference": "Fictional staging payment B"
}
```

For the partial-payment scenario, record less than its due balance:

```json
{
  "amount": "50.00",
  "method": "CASH",
  "idempotencyKey": "demo-dine-partial-01",
  "reference": "Fictional staging till receipt"
}
```

Confirm statuses `PARTIALLY_PAID` and then `PAID` using the invoice summary.
The final payment should set its linked order to `PAID`. For dine-in, table
release happens only after the invoice is fully paid and no other active order
remains at that table. The `amount` must not exceed `amountDue`; when totals
make the fixed example amount inappropriate, use a safe smaller amount based
on the fetched total. Reuse an idempotency key only for an identical retry;
never reuse it for a different payment.

### Optional invoice reissue workflow

Use the unpaid `invoiceTakeawayOpenId` only after confirming it is `OPEN` with
zero payments. This optional scenario changes that invoice to `VOID` and creates
a replacement; it requires prior staging approval and the server-side feature
flag described above.

The Postman **Invoice Recovery (Flagged; Run After Void)** folder uses
`scenarioOrderId` and `scenarioInvoiceId` from the discount scenario.
Use its Cashier checks before recovery and an Admin or Manager `accessToken`
for reissue. Set `reissueWithDiscount` before running the folder. The
pre-request scripts skip the unselected alternative. For the manual example
below, use the takeaway IDs from the same order throughout.

1. As Admin or Manager, void the open invoice:

   `POST {{baseUrl}}/billing/{{invoiceTakeawayOpenId}}/void`

   ```json
   {"reason":"Approved staging billing correction"}
   ```

   Expect `200` and `data.invoice.status: "VOID"`.
2. Confirm that ordinary creation cannot replace the void invoice. Send
   `POST {{baseUrl}}/billing` with `{"orderId":"{{orderTakeawayOpenId}}"}`.
   Expect `409` for Cashier, Manager or Admin. A Cashier calling reissue with
   a valid reason receives `403`. Stop if either request creates an invoice.
3. As Admin or Manager, choose **one** replacement request for this void invoice.

   `POST {{baseUrl}}/billing/{{invoiceTakeawayOpenId}}/reissue`

   ```json
   {"recoveryReason":"Corrected the staging billing entry"}
   ```

   This body produces no discount. Expect null discount ID and reason and
   a zero discount amount, even if the original was discounted.

   To apply a discount instead, select an eligible ID from `GET /billing/discounts`
   and use this alternative body on an unreplaced void invoice.

   ```json
   {"recoveryReason":"Corrected the staging billing entry","discountId":"{{discountId}}","discountReason":"Approved staging discount"}
   ```

   Check the current configured value, including when reselecting the original
   ID. Inactive or deleted selections return `404`. Expired or excessive
   selections return `409`. Do not send amounts, tax rates or an order ID.

   Expect `201` for a valid request. Save `data.invoice.id` and
   `data.invoice.invoiceNumber` as `replacementInvoiceId` and
   `replacementInvoiceNumber`. Check that the original amounts are unchanged
   and the replacement uses the original tax ID and rate. A zero total yields
   `PAID` without a payment row.
4. Verify both sides:

   - `GET {{baseUrl}}/billing/{{replacementInvoiceId}}` returns
     `replacesInvoiceId: "{{invoiceTakeawayOpenId}}"` and
     `replacementInvoiceId: null`.
   - `GET {{baseUrl}}/billing/{{invoiceTakeawayOpenId}}` returns
     `replacementInvoiceId: "{{replacementInvoiceId}}"`.
   - `GET {{baseUrl}}/billing/order/{{orderTakeawayOpenId}}` returns the new
     non-void invoice.

If reissue returns `404` while disabled or `409` for an eligibility conflict,
stop and follow up with the staging owner; do not bypass the guard or edit
database records. This optional workflow adds one historical invoice row: the
core population count remains three initial invoices, with four invoice rows
after a successful reissue.

## 10. Unsupported operations

The API surface is mounted in
[routes/index.ts](../../backend/src/routes/index.ts); it includes Auth,
Customers, Dining Tables, Employees, Menu, Orders, Kitchen, Inventory, and
Billing.

| Entity / operation | Current limitation | Proposed path for review |
|---|---|---|
| Tax create/update | No Tax API. Billing reads active rows; more than one active tax makes invoice creation fail. | Have the staging DB owner review a separate TLS-protected, least-privilege provisioning operation; confirm exactly one active tax before invoice tests. |
| Discount create/update | The lookup is read-only. | Use `GET /billing/discounts` to discover configured discounts. Request separate provisioning only for missing scenarios. |
| Reservations | `Reservation` exists in Prisma schema, but no reservation route/controller/service is mounted. | Not testable through the current API; do not invent a URL. |
| Reports / dashboard aggregates | No report route is mounted. | Validate screens only from available list/summary APIs; report endpoints require separate product/API implementation. |
| Menu images | `MenuItemImage` exists in schema but there is no image management endpoint. | Do not attempt image creation through a fabricated API. |
| Order-to-inventory consumption | Recipes exist but order/kitchen services do not consume ingredient stock. | Use purchase receipt and explicit stock APIs to test inventory; do not claim recipe consumption is integrated. |
| Historical timestamps | Creation APIs do not accept `createdAt`, `paidAt`, or backdated transaction times. | API-created data is current-time data; historical reporting fixtures require a separately reviewed mechanism, not a Postman payload. |
| Refunds/payment edits/deletes | No payment update, delete, refund, or reversal endpoint. | Keep payment scenarios to partial and full successful payments plus safe rejected overpayment attempts. |
| Kitchen served state | Kitchen service accepts `PENDING`, `PREPARING`, `READY`; it does not expose a served transition. | Complete the Order via its own status route; ticket remains READY. |

The API supplies assignable role IDs and eligible discount IDs. Tax and
discount configuration remain separate from this guide.

## 11. API testing checklist

Run positive population requests before negative cases. Use records deliberately
chosen for negative cases and avoid DELETE/restore or destructive cleanup.

| Module | Positive checks | Safe negative checks |
|---|---|---|
| Auth | Admin and each demo role login; `GET /auth/me` returns matching role | Missing/invalid bearer token returns `401`; invalid email/password login returns `401` (avoid repeated login attempts; rate limit applies) |
| Employees | Admin lists and reads created demo employees | Waiter `GET /employees` returns `403`; duplicate email create returns `409`; missing/invalid role ID returns `404` |
| Customers | Create and read all 15; update a demo customer's name; discover deleted customers as Admin/Manager | Duplicate email returns `409`; malformed email/phone returns `400`; Chef access to deleted discovery returns `403` |
| Dining tables | Create/read; observe `AVAILABLE → OCCUPIED → AVAILABLE` around dine-in order payment; discover deleted tables as Admin/Manager | Duplicate `tableNumber` returns `409`; capacity `0` returns `400`; invalid status enum returns `400`; non-restorer discovery returns `403` |
| Menu | Create/read categories, items, variants, groups, modifiers; verify active/available menu; discover deleted records by parent as Admin/Manager | Duplicate category/variant/group/modifier names return `409`; negative variant price or `maxSelect < minSelect` returns `400`; non-restorer discovery returns `403` |
| Inventory | Create/read units, ingredients, suppliers, recipes; discover deleted ingredients, suppliers and recipes; receive orders and inspect stock ledger | Duplicate unit/ingredient names return `409`; duplicate recipe for an active or soft-deleted menu item returns `409`; restore with a deleted menu item/ingredient returns `409`; recipe duplicate ingredient IDs or zero quantity return `400`; insufficient stock usage/wastage returns `400` without reducing stock; non-restorer discovery returns `403` |
| Purchase orders | Verify `DRAFT → ORDERED → RECEIVED` and PURCHASE transactions | Attempt `DRAFT → RECEIVED` or receive twice; expect an invalid-transition/conflict response and no second receipt |
| Orders | Create dine-in/takeaway; verify snapshots and table status; transition a ready order to served/completed; filter orders by `status=PAID`; discover deleted orders as Admin/Manager | Dine-in without table, takeaway with table, quantity `0`, duplicate modifier IDs, unavailable variant, occupied table, or manual `PENDING → PAID` returns `400`/`409` as applicable; Billing alone sets `PAID`; non-restorer discovery returns `403` |
| Kitchen | Start ticket and mark every ticket item preparing then ready; verify order synchronization | Try READY before all items are ready, invalid enum, or READY directly from PENDING; expect `400`/`409` and unchanged valid state |
| Billing | Create invoice after completion; verify totals; partial then exact-balance payment; optionally void/reissue an unpaid open invoice with prior flag approval | Create invoice for non-COMPLETED order; cashier applies discount/reissue; malformed recovery reason or unexpected amount/tax/order fields; disabled reissue flag; payment exceeds due; reuse idempotency key with different details |

Use GET requests after every workflow transition. For negative tests, use
known IDs and payloads that fail validation or state checks before mutation.
Never run negative tests against a real customer record or attempt destructive
delete/restore operations as a cleanup strategy.

## Deleted-record recovery discovery

The collection includes read-only discovery requests for soft-deleted customers,
dining tables, menu categories/items/variants/modifier groups/modifiers, orders,
ingredients, and suppliers. Run these requests as `ADMIN` or `MANAGER`; these
roles match the existing restore permissions. Discovery does not restore or
modify records. Existing active-list requests continue to show active records
only.

The customer and order summaries omit contact information, related employee or
customer details, line items, and financial amounts. Ingredient discovery omits
cost/stock values, and supplier discovery omits contact details. Search deleted
customers by name only. The deleted menu item request accepts `categoryId`;
restore the category first if it is deleted. Variant and modifier-group
discovery requires an active menu item/category, and modifier discovery
requires an active modifier group and menu item/category. Use each result's
`id` with its existing restore request; all established restore eligibility
checks remain in force.

- [ ] As `ADMIN` or `MANAGER`, query each deleted-record discovery request and verify its search, pagination, and parent filters.
- [ ] As a non-restorer such as `WAITER` or `CHEF`, verify discovery returns `403`.
- [ ] Verify active-list requests remain unchanged and do not include soft-deleted records.

See [DELETED_RECORD_RECOVERY.md](../api/DELETED_RECORD_RECOVERY.md) for all
endpoints, query filters, and response summary fields.

## 12. Progress and expected counts

| Phase | Completion | Target records |
|---|---|---:|
| 0. Preflight, auth, and role-ID mapping | [ ] | Existing 5 roles/admin verified; no role writes |
| 1. Employees, customers, tables | [ ] | 4 demo employees + existing admin; 15 customers; 12 tables |
| 2. Menu | [ ] | 7 categories; 32 items; 50 variants; 8 modifier groups; 16 modifiers |
| 3. Inventory | [ ] | 5 units; 22 ingredients; 4 suppliers; 8 recipes; 4 received POs; 22 stock rows and purchase ledger entries |
| 4. Orders | [ ] | 4 orders (2 dine-in, 2 takeaway); 2 tables initially occupied |
| 5. Kitchen / completion | [ ] | 4 auto-created tickets; 3 completed orders, 1 pending ticket |
| 6. Billing / payments | [ ] | 3 initial invoices (1 paid, 1 partial, 1 open); 3 payments; optional reissue adds 1 replacement lineage row |
| 7. Verification and safe negative tests | [ ] | GET verification completed for each supported module |

Counts describe this guide's successful first run. Existing staging data is
preserved and is not included in the demo-only targets. If a create request
returns `409`, stop and inspect the existing record; do not delete data to
force a rerun. The guide does not create tax/discount records, so invoice tax
and discounts depend on the separately approved provisioning described above.

## Source-of-truth files

- API routes: `backend/src/routes/index.ts` and each module's `*.routes.ts`.
- Request payload contracts: each module's `*.validation.ts`.
- Permissions and state transitions: module `*.constants.ts` and `*.service.ts`.
- Schema relationships and enums: `backend/prisma/schema.prisma`.
- Postman variables and existing requests: `backend/postman/Restaurant-OS.postman_collection.json`.
- Billing calculations and endpoint detail: `docs/api/BILLING_API.md`.
