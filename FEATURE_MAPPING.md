# Feature Mapping

Status meanings:
- **ALREADY IMPLEMENTED**: real route, model, service and UI/functionality exist.
- **PARTIALLY IMPLEMENTED**: some stages or fields exist, but the revised workflow is incomplete.
- **NEEDS MODIFICATION**: existing implementation can be reused but role, route or data model must change.
- **NOT IMPLEMENTED**: no usable implementation exists.
- **SHOULD BE REMOVED FROM UI**: audit/history may remain in backend but navigation should not expose it.

## Inventory

| Feature | Role | Status | Models | Routes | Service/template/JS | Required action |
|---|---|---|---|---|---|---|
| Product management | Staff/Owner | NEEDS PERMISSION CHANGE | `Category`, `Product`, `InventoryBatch` | `/products`, `/products/add`, `/products/edit/<id>`, toggle/delete | `product_routes.py`, `InventoryService`, product templates, Bootstrap | Staff registration is implemented, but owner currently owns edit/status/delete. Revised requirements move categories and product registration fully to Staff while Owner should monitor. Define whether Staff may edit/delete. |
| Category management | Staff | NEEDS PERMISSION CHANGE | `Category` | `/categories` | `product_routes.py`, category template | Route is currently Owner-only. Change to Staff/possibly shared and preserve owner read access if appropriate. |
| Stock monitoring | Staff/Owner | ALREADY IMPLEMENTED | `Product`, `InventoryBatch` | `/products`, `/inventory` | inventory service, product/inventory templates | Owner currently owns `/inventory`; expose inventory view to Staff. |
| Low-stock alerts | Staff/Owner | ALREADY IMPLEMENTED | `Product`, `Notification` | `/inventory/alerts`, dashboard | `InventoryService`, analytics service | Existing logic calculates stock <= minimum and creates notifications. Move Staff access to alerts. |
| Out-of-stock alerts | Staff/Owner | ALREADY IMPLEMENTED | `Product`, `Notification` | `/inventory/alerts`, dashboard | `InventoryService` | Existing logic is implemented. Add shared Staff/Owner route permission. |
| Expiry alerts | Staff/Owner | ALREADY IMPLEMENTED | `InventoryBatch`, `Notification` | `/inventory/alerts`, `/inventory?status=near_expiry` | `InventoryService`, inventory template | Existing 30-day and expired-batch logic can be shared. |
| Inventory batches | Owner/Staff | ALREADY IMPLEMENTED | `InventoryBatch`, `PurchaseItem` | `/inventory`, purchase approval receiving | `InventoryService` | Reuse FEFO batches. Staff receiving report needs a workflow to create or confirm batches. |
| Stock movements | Owner/Staff read | ALREADY IMPLEMENTED | `StockMovement`, `InventoryBatch` | `/inventory/movements` | `InventoryService`, movements template | Existing audit is Owner-only. Add Staff own/history view only if required; preserve Owner complete view. |
| Wastage | Staff/Owner | PARTIALLY IMPLEMENTED | `InventoryBatch`, `StockMovement` | `/inventory/wastage` | `InventoryService.record_batch_wastage` | Owner currently records wastage. Revised workflow expects Staff to record damaged goods during goods receiving and existing wastage remains available. |

## Procurement

| Feature | Role | Status | Models | Routes | Service/template/JS | Required action |
|---|---|---|---|---|---|---|
| Staff stock requirement request | Staff | PARTIALLY IMPLEMENTED | `Purchase`, `PurchaseItem`, `User` | `/purchases/new`, `/purchases` | purchase routes/template | Existing new purchase route submits an immediate approval stock/purchase request, but it contains supplier, invoice, batch and quantity details that belong to later receiving stages. Split into requirement requests and receiving stages. |
| Request history | Staff/Owner | ALREADY IMPLEMENTED | `Purchase` | `/purchases`, `/purchases/view/<id>` | purchase template | Staff is filtered to own `created_by`; Owner sees all. |
| Owner request review | Owner | ALREADY IMPLEMENTED | `Purchase`, `PurchaseItem`, `AuditLog` | approve/reject routes | purchase routes/view | Reuse status and quantity adjustment mechanics; but status vocabulary must map to request vs receiving stages. |
| Quantity modification | Owner | ALREADY IMPLEMENTED | `PurchaseItem.approved_quantity`, adjustment reason | `/purchases/<id>/approve` | purchase route/template | Preserve original quantity and approved quantity. |
| Supplier management | Owner | ALREADY IMPLEMENTED | `Supplier` | `/suppliers` | supplier routes/template | Reuse with Owner-only management. |
| Supplier selection | Owner | PARTIALLY IMPLEMENTED | `Supplier`, `Purchase` | Purchase form | purchase form | Owner currently has no revised purchase-order route; existing submission form allows staff to select/create supplier. Move supplier selection to Owner purchase order. |
| Purchase orders | Owner | NEEDS MODIFICATION | `Purchase`, `PurchaseItem` | none specific; `/purchases/new` | purchase routes/templates | Existing route is Staff-oriented and status currently represents approval receipt. Add explicit purchase-order stage and relationship to requirement. |
| Purchase order history | Owner/Staff read | PARTIALLY IMPLEMENTED | `Purchase` | `/purchases`, `/purchases/view/<id>` | purchase templates | Existing purchase list can become order/approval history with additional status fields. |
| Goods receiving | Staff | NOT IMPLEMENTED | Proposed `GoodsReceivingReport`, receiving lines | none | none | Add staff receive-against-purchase-order page. |
| Partial deliveries | Staff/Owner | NOT IMPLEMENTED | New receiving/report fields | none | none | Track ordered, delivered, accepted, damaged and missing quantities per item. |
| Damaged/missing goods | Staff | NOT IMPLEMENTED | New receiving line fields or extension | none | none | Capture damaged and missing quantities and reasons. |
| Receiving reports | Staff submits; Owner reviews | NOT IMPLEMENTED | New report and report-item models | none | none | Add report numbering, submission status, reviewer, timestamps and discrepancy fields. |

## Financial management

| Feature | Role | Status | Models | Routes | Required action |
|---|---|---|---|---|---|
| Supplier invoices | Owner/Staff | PARTIALLY IMPLEMENTED | `Purchase.invoice_number`, `PurchaseItem` | purchase view/form | Existing invoice is Purchase header. Add report linkage and supplier purchase invoice metadata. |
| Supplier payments | Owner | NOT IMPLEMENTED | none | none | Create `SupplierPayment` model and Owner-only route/API. |
| Partial payments | Owner | NOT IMPLEMENTED | none | none | Add payment amount, date, method, reference and cumulative paid amount. |
| Outstanding balances | Owner | NOT IMPLEMENTED | none | none | Derive from purchase total less supplier payments or store calculated amount with constraints. |
| Payment history | Owner | NOT IMPLEMENTED | none | none | Create payment rows and detail/list UI. |
| Purchase expenses | Owner | PARTIALLY IMPLEMENTED | `Expense`, `Purchase.total_amount` | `/expenses`, purchase list | Existing operating expenses and purchase totals are separate concepts; retain both. |

## Supermarket operations

| Feature | Role | Status | Models/routes/service/JS | Required action |
|---|---|---|---|---|
| Barcode scanning | Staff | ALREADY IMPLEMENTED | `scanner.js`, html5-qrcode, `BillingService` | Preserve; staff POS is currently the relevant role. |
| Manual barcode entry | Staff | ALREADY IMPLEMENTED | `billing.js`, `/api/billing/product-lookup/<barcode>` | Preserve; add fallback to future receiving pages if desired. |
| Product lookup | Staff | ALREADY IMPLEMENTED | `BillingService.find_product_by_barcode`, billing route | Reuse for Staff product search and receiving. |
| POS | Staff | ALREADY IMPLEMENTED | `/billing`, `BillingService`, `billing.js` | Owner route access was restricted. Continue Staff-only role. |
| Billing | Staff | ALREADY IMPLEMENTED | `/api/billing/checkout`, Sale/SaleItem | Reuse unchanged. |
| Sales | Staff/Owner | ALREADY IMPLEMENTED | `/sales`, `Sale`, `SaleItem` | Cashiers see own sales; Owner sees all. |
| Returns | Staff/Owner read | ALREADY IMPLEMENTED | `/returns`, `/returns/search-sale`, `/returns/new` | Reuse Staff processing and Owner read/report access if added. |

## Management

| Feature | Role | Status | Existing source | Required action |
|---|---|---|---|---|
| Owner dashboard | Owner | ALREADY IMPLEMENTED | `dashboard_routes.py`, dashboard template | Add purchase-order, receiving-report and outstanding-payments cards later. |
| Staff dashboard | Staff | PARTIALLY IMPLEMENTED | Root redirects to POS; no dedicated inventory/request dashboard | Create or adapt compact Staff landing page to inventory, alerts, requests and receiving. |
| Staff management | Owner | ALREADY IMPLEMENTED | `/employees`, employee template/routes | Reuse. |
| Individual staff activity | Owner | PARTIALLY IMPLEMENTED | `/employees/activity`, `AuditLog` | Route exists, but UI is global and navigation is labelled System Audit. Replace with individual staff activity view while retaining backend audit. |
| Notifications | Shared | ALREADY IMPLEMENTED | `Notification`, dashboard context | Existing global alerts should be Staff/Owner visible according to role. |
| Analytics | Owner | ALREADY IMPLEMENTED | analytics routes/services/templates | Reuse for Owner. |
| Reports | Owner | ALREADY IMPLEMENTED | report routes/service/templates | Reuse and add procurement/payment reports later. |

## UI removal

- General **System Audit Trail** navigation is **SHOULD BE REMOVED FROM UI**.
- Keep `AuditLog` and audit writes unchanged in backend.
- Replace with an Owner **Staff Activity** view filtered by staff and module.

## Corrected Architecture (Authoritative)

The procurement flow must be modeled as four distinct stages rather than as one `Purchase`.

| Feature | Responsible role | Status | Existing/new source | Required action |
|---|---|---|---|---|
| Staff stock requirement | Staff/Cashier | PARTIALLY IMPLEMENTED | New `StockRequirement` and `StockRequirementItem`; reuse `AuditLog` | Replace the supplier/invoice-oriented `/purchases/new` request form. The new requirement records no supplier and creates no inventory. |
| Requirement review and quantity adjustment | Owner/Manager | NEEDS MODIFICATION | Existing review fields in `PurchaseItem` must not be reused as requirement fields | Review/approve/reject with `StockRequirementItem.original_quantity`, `approved_quantity` and adjustment reason. |
| Supplier purchase order | Owner/Manager | NEEDS MODIFICATION | Existing `Purchase`, `PurchaseItem`, `Supplier` | Add `stock_requirement_id` to `Purchase`. Owner creates the order from approved requirement items. |
| Purchase order quantities | Owner/Manager | NEEDS MODIFICATION | Existing `PurchaseItem.quantity` becomes ordered quantity | Preserve `quantity` as the order quantity; receiving quantities belong to new receiving models. |
| Goods receiving report | Staff/Cashier | NOT IMPLEMENTED | New `GoodsReceivingReport` and `GoodsReceivingItem` | Staff submits a report against an order and one or more invoice numbers. |
| Delivered, accepted, damaged, rejected quantities | Staff/Cashier | NOT IMPLEMENTED | New receiving item fields | Enforce `delivered = accepted + damaged + rejected`; `outstanding = ordered - delivered`. |
| Immediate inventory update | Staff/Cashier submission | NOT IMPLEMENTED | Existing `InventoryBatch`, `InventoryService`, `StockMovement` | Accepted quantity creates batch/movement once in the report-submission transaction. Owner review never receives inventory again. |
| Receiving correction | Staff/Owner | NOT IMPLEMENTED | New receiving correction models or immutable correction rows | Preserve original receiving line; add correction rows and compensating stock movements. |
| Owner receiving review | Owner/Manager | NOT IMPLEMENTED | Goods receiving report status/reviewer/audit fields | Review, investigate discrepancies and confirm; review must not change stock a second time. |
| Supplier payment | Owner/Manager | NOT IMPLEMENTED | New `SupplierPayment` | Owner records full/partial payments; Supplier and Staff cannot access payment routes. |
| Outstanding supplier balance | Owner/Manager | NOT IMPLEMENTED | Derived from purchase/invoice and payment totals | No payment or receiving route may create stock twice or payments twice. |

Historical purchases remain separate compatibility records. Current `PENDING_APPROVAL`, `APPROVED` and `REJECTED` fields were introduced for a previous workflow and must not be silently backfilled or used to determine receiving status.
