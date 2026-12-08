# Database Mapping

## Existing Models

### User
- Columns: `id`, `username`, `email`, `password_hash`, `role`, `full_name`, `phone`, `is_active`, `created_at`, `updated_at`.
- Role values: `OWNER`, `CASHIER`.
- Relationships: employee profile, sales, purchases, audit logs, returns, expenses, stock movements.
- Revised mapping: rename application meaning only through UI; no need to add a database role name. Staff/Cashier is `CASHIER`, Owner/Manager is `OWNER`.

### Employee
- Columns: employee code, designation, salary, hire date, emergency contact, notes.
- Relationship: one-to-one with `User`.
- Support: individual staff profiles and activity filtering can reuse this model.

### AuditLog
- Columns: user, action, module, details, IP address, timestamp.
- Support: retains backend staff activity. Individual staff filtering uses `user_id`.
- No database change is required for basic activity history.

### Category
- Standard id/name/description/active/timestamp fields.
- Reused by Product; no schema change is required for Staff category management.

### Product
- Name, category, unique barcode, purchase/selling price, current stock, minimum stock, unit, description, active, timestamps.
- `current_stock` is the only shared available-stock counter.
- Reused for replenishment requirements, receiving and POS.

### InventoryBatch
- Product, supplier, `purchase_item_id`, batch number, purchase date, expiry date, unit cost, received quantity, remaining quantity, active flag.
- Strongly reusable for Staff receiving and FEFO.
- Limitation: no received/damaged/missing breakdown and no receiving-report relationship.

### StockMovement
- Product, batch, movement type, reference, quantity change, quantity after, notes, user, timestamp.
- Reused for purchase receipt, sale, return and wastage.
- `reference_id` should be expanded to receiving report or purchase order number.

### Supplier
- Contact, company, phone, email, address, payment details, active flag.
- Limitation: no balance or payment-history relationship.

### Purchase
- Supplier, invoice, purchase date, total, payment status, status, notes, creator, timestamp.
- Recently added approval fields: `approved_by`, `approved_at`, `rejection_reason`.
- Existing status: `RECEIVED`, `ORDERED`, `CANCELLED`, plus recent values `PENDING_APPROVAL`, `APPROVED`, `REJECTED`.
- Limitation: one model is being used for an approval stock request and purchase, which cannot cleanly represent requirement, purchase order, partial delivery and receiving stages.

### PurchaseItem
- Purchase, product, batch, expiry, quantity, unit price, subtotal.
- Recently added: `approved_quantity`, `quantity_adjustment_reason`.
- Limitation: lacks ordered/received/accepted/damaged/missing quantities and receiving-report link.

### Sale, SaleItem
- Existing POS and FEFO models are complete enough for revised operations.
- No procurement schema change is required.

### Return, ReturnItem
- Existing customer return processing is reusable for sales.
- No procurement schema change is required.

### Expense
- Operating expense model only.
- Supplier payments are a separate financial concept and need a new model.

### Notification
- Low-stock, out-of-stock, expiry and system notifications.
- Reusable for Staff alerts.

## Revised Workflow Mapping

| Requirement | Existing support | Classification |
|---|---|---|
| Staff stock requirement requests | `Purchase.created_by`, `Purchase.status=PENDING_APPROVAL`, `PurchaseItem.quantity` | **Reuse existing field**, but **add relationship** to future purchase order and split status vocabulary |
| Owner-reviewed quantities | `PurchaseItem.quantity`, `approved_quantity`, adjustment reason | Reuse existing fields |
| Supplier purchase orders | `Purchase`, `PurchaseItem`, `Supplier` | Reuse models; **modify status** and add order stage fields |
| Actual delivered quantities | Not present | **Add field/model** |
| Accepted quantities | No direct field | **Add field** |
| Damaged quantities | No receiving-line field | **Add field** |
| Missing quantities | No receiving-line field | **Add field** |
| Batch/expiry at receiving | `PurchaseItem.batch_number`, `expiry_date`; `InventoryBatch` | Reuse, but receiving lines need separate report linkage |
| Goods receiving report | Not present | **Create new model** |
| Supplier invoices | `Purchase.invoice_number` | Reuse existing field; link invoice to receiving report/payment |
| Full/partial supplier payments | Not present | **Create new model** |
| Outstanding balances | Not calculated or stored | **Add relationship/model or calculated field** |
| Individual Staff activity | `AuditLog.user_id` | No change required for basic filtering |

## Suggested New Procurement Models

### StockRequirement
Optional but recommended if Purchase must remain an order.
- `id`, `requested_by`, `status`, `reviewed_by`, `reviewed_at`, `rejection_reason`, timestamps.
- Relationship to requirement items.

### StockRequirementItem
- Requirement, product, requested quantity, approved quantity, adjustment reason.

### GoodsReceivingReport
- `id`, `report_number`, `purchase_id`, `received_by`, `submitted_at`, `status`, `reviewed_by`, `reviewed_at`, `invoice_number`, `delivery_notes`.

### GoodsReceivingItem
- Receiving report, purchase item, product, ordered quantity, delivered quantity, accepted quantity, damaged quantity, missing quantity, batch number, expiry date, unit cost.

### SupplierPayment
- `id`, `supplier_id`, `purchase_id`, `amount`, `payment_date`, `payment_method`, `reference_number`, `recorded_by`, `notes`, timestamp.

Purchase status extension can include:
`DRAFT`, `SUBMITTED`, `APPROVED`, `REJECTED`, `ORDERED`, `PARTIALLY_RECEIVED`, `RECEIVED`, `CLOSED`, `CANCELLED`.

Receiving report status can include:
`PENDING_REVIEW`, `APPROVED`, `DISCREPANCY_REVIEWED`, `REJECTED`.

## Existing Purchase Fields to Preserve

Do not migrate historical purchases to new pending statuses automatically.
- Existing `RECEIVED`, `ORDERED`, `CANCELLED` values must remain valid.
- Existing recent approval values must remain valid.
- `Purchase.status=PENDING_APPROVAL` should not be inferred for old records.
- Existing `PurchaseItem.quantity` must remain the original submitted quantity.
- `approved_quantity` must remain nullable for historical records.

## Migration Risks

- SQLite: schema-alter helper uses `ALTER TABLE`; it cannot guarantee constraints or foreign keys on the approval fields.
- MySQL: status was changed from ENUM to VARCHAR in the DDL, but existing MySQL installations require explicit migration and enum alteration handling.
- MySQL/SQLite: foreign keys for approver and new receiving/payment models must be added safely.
- Numeric values: use DECIMAL/NUMERIC consistently for balances and payments.
- Existing data: backfill no purchase to `PENDING_APPROVAL`.
- Duplicate prevention: enforce receiving report approval once and payment idempotency in transaction logic.
- Transaction risk: inventory must update atomically with receiving report acceptance and movement creation.

## Corrected Procurement Mapping (Authoritative)

The revised architecture separates the models into three independent lifecycle stages:

1. `StockRequirement` / `StockRequirementItem` represent replenishment requests from Staff.
2. `Purchase` / `PurchaseItem` represent actual supplier purchase orders created by Owner.
3. `GoodsReceivingReport` / `GoodsReceivingItem` represent each supplier delivery and Staff's physical receiving record.

`Purchase.stock_requirement_id` is nullable and optional. It connects an order to an approved requirement when the order originated from one. Direct Owner-created orders are valid and have no requirement link.

### Required New/Modified Fields

| Model or change | Classification | Purpose |
|---|---|---|
| `StockRequirement` | New | Header for Staff replenishment request |
| `StockRequirementItem` | New | Requested and approved quantity per product |
| `Purchase.stock_requirement_id` | Modified | Optional link to approved requirement |
| `Purchase.order_status` or compatible status extension | Modified | Keep purchase order lifecycle separate from legacy `status` |
| `PurchaseItem.quantity` | Existing/reinterpreted | Ordered quantity for a purchase order |
| `GoodsReceivingReport` | New | One delivery report, potentially multiple reports for one order |
| `GoodsReceivingItem` | New | Ordered, delivered, accepted, damaged, rejected and outstanding quantities |
| `GoodsReceivingCorrection` | New | Immutable correction to a submitted receiving report |
| `GoodsReceivingCorrectionItem` | New | Before/after quantity values and compensating movement |
| `SupplierPayment` | New | Full/partial payment by Owner |
| `SupplierInvoice` | New, conditional | Use only if one purchase order can carry multiple supplier invoice documents |

### Receiving Quantity Rules

For every receiving report item:

```text
delivered = accepted + damaged + rejected
outstanding = max(0, ordered - cumulative_delivered)
cumulative_delivered = sum(delivered quantities from accepted report submissions)
```

`damaged` and `rejected` do not increase stock. `accepted` is the only receiving quantity that can create an inventory batch and positive stock movement.

Do not interpret `PurchaseItem.quantity` as delivered quantity. It is the ordered quantity. Historical `PurchaseItem.quantity` remains compatible as an ordered quantity only when used in new purchase-order contexts; old records without receiving rows retain their legacy meaning and must not be recalculated.

### Corrections

Submitting a correction must:
- preserve the original `GoodsReceivingReport` and `GoodsReceivingItem`;
- create a new immutable correction record;
- reverse or compensate inventory only for accepted quantities that are being changed;
- create one stock movement per correction;
- update the report snapshot only after the transaction succeeds.

Owner review of an original or corrected report must be read-only for inventory. It may approve, reject or request correction, but must not call `receive_purchase_batch` again.

### Payments

Payment balances should be derived from invoice or purchase order totals minus posted `SupplierPayment` amounts. For unresolved payment allocation, avoid storing mutable only-balance fields. Use an indexed calculation or a clearly audited balance snapshot.
