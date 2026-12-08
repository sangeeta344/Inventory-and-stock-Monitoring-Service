# Final Database Design

## Design principles

- Database role values remain `OWNER` and `CASHIER`.
- Application terminology: Owner/Manager and Staff/Cashier.
- Procurement is separated into requirements, purchase orders and receiving reports.
- Inventory is changed only by accepted goods or existing POS/return/wastage operations.
- Corrections are immutable and auditable.
- Supplier balances are calculated or audited; no payment path bypasses `SupplierPayment`.

## Existing models

### User — existing
- `id` PK
- `username` unique
- `email` unique
- `password_hash`
- `role` (`OWNER` / `CASHIER`)
- `full_name`, `phone`, `is_active`
- timestamps
- Relationships: employee profile, purchases, sales, audit logs, stock movements, returns and expenses.

### Employee — existing
- One-to-one with `User`.
- Stores employee code, designation, salary, hire date, emergency contact and notes.

### AuditLog — existing
- User, action, module, details, IP address and timestamp.
- Used for staff activity and immutable operational audit.

### Category — existing
- `id`, unique `name`, description, active, created timestamp.
- Indexed by name and active status.

### Product — existing
- `id`, name, category FK, unique barcode, purchase/selling price, current stock, minimum stock, unit, description, active, timestamps.
- Existing indexes: barcode, stock and active status.
- `current_stock` remains the aggregate available stock. Batches remain FEFO detail.

### InventoryBatch — existing, preserve
- `id`, product FK, supplier FK, purchase item FK, batch number, purchase date, expiry date, unit cost, received quantity, remaining quantity, active and timestamp.
- It is a valid receipt record for accepted receiving quantities.
- `purchase_item_id` should remain a link to the original order line only where it applies; it must not be the sole receiving identity.

### StockMovement — existing, preserve
- `id`, product, optional batch, movement type, reference ID, quantity change, quantity after, notes, creator and timestamp.
- Receiving submissions and corrections must use separate receipt/correction references.
- Existing movement types remain valid.

### Supplier — existing
- Contact, company, phone, email, address, payment details, active flag and timestamp.
- Used by purchase orders.

### Purchase — existing, modified
Keep all existing columns and relationships.

Recommended additional columns:
- `stock_requirement_id` nullable FK to `StockRequirement`
- `order_status` nullable or standard status column with values `DRAFT`, `ORDERED`, `PARTIALLY_RECEIVED`, `RECEIVED`, `CLOSED`, `CANCELLED`
- `ordered_by` nullable FK to `User`
- `ordered_at` nullable timestamp
- `subtotal_amount`, `tax_amount`, `shipping_amount` if not already represented

Indexes:
- `stock_requirement_id`
- `supplier_id`, `purchase_date`, `status`/`order_status`
- `invoice_number`

Compatibility:
- Do not drop or reinterpret `status`, `payment_status`, `created_by`, `created_at`, `invoice_number`, `purchase_date`, `total_amount` or item `quantity`.
- Existing `RECEIVED`, `ORDERED`, `CANCELLED`, `PENDING_APPROVAL`, `APPROVED` and `REJECTED` status values remain allowed.
- New code must read a capability based on stage records, not assume every purchase is a modern purchase order.

### PurchaseItem — existing, modified
Keep all existing columns and relationships.

Recommended additional columns:
- `ordered_quantity` nullable numeric/integer compatibility alias? Prefer no duplicate field initially.
- `line_status` optional

For implementation-ready semantics:
- `quantity` is the final approved ordered quantity for a new purchase order.
- `batch_number` and `expiry_date` remain legacy fields and can be snapshot data, but actual receiving batch data belongs in `GoodsReceivingItem`.
- `approved_quantity` and `quantity_adjustment_reason` retain historical approval data and must not be populated or changed by receiving workflows.

Indexes:
- purchase, product, batch number.

## New requirement models

### StockRequirement — new
| Column | Type | Constraints |
|---|---|---|
| `id` | integer PK | |
| `request_number` | varchar(50) | unique, indexed |
| `requested_by` | integer FK `users.id` | not null |
| `status` | varchar(30) | `PENDING`, `APPROVED`, `REJECTED`, `ORDER_CREATED`, `CANCELLED` |
| `reviewed_by` | integer FK `users.id` | nullable |
| `reviewed_at` | datetime | nullable |
| `rejection_reason` | text | nullable |
| `notes` | text | nullable |
| `created_at` | datetime | not null |
| `updated_at` | datetime | not null |

Relationships:
- has many `StockRequirementItem`
- may have many `Purchase` orders, normally one primary order
- creator and reviewer are `User` relationships.

Indexes:
- status, requested_by, created_at.

### StockRequirementItem — new
| Column | Type | Constraints |
|---|---|---|
| `id` | integer PK | |
| `stock_requirement_id` | integer FK | not null, cascade |
| `product_id` | integer FK `products.id` | not null |
| `original_quantity` | integer | not null, `> 0` |
| `approved_quantity` | integer | nullable, `>= 0` |
| `quantity_adjustment_reason` | text | required in application when approved differs |
| `unit` | varchar(20) | snapshot |
| `created_at` | datetime | not null |

Uniqueness:
- `(stock_requirement_id, product_id)` is recommended, or repeated lines are allowed if the requirement explicitly supports batches. One item per product is simplest.

## New receiving models

### GoodsReceivingReport — new
| Column | Type | Constraints |
|---|---|---|
| `id` | integer PK | |
| `report_number` | varchar(50) | unique, indexed |
| `purchase_id` | integer FK `purchases.id` | not null |
| `submitted_by` | integer FK `users.id` | not null |
| `submitted_at` | datetime | not null |
| `status` | varchar(30) | `SUBMITTED`, `UNDER_REVIEW`, `APPROVED`, `CORRECTION_REQUIRED`, `CORRECTED`, `CANCELLED` |
| `reviewed_by` | integer FK `users.id` | nullable |
| `reviewed_at` | datetime | nullable |
| `invoice_number`/`invoice_id` | invoice reference | see SupplierInvoice decision |
| `delivery_reference` | varchar(100) | nullable |
| `delivery_date` | date | not null |
| `notes` | text | nullable |
| `inventory_applied` | boolean | not null, default false |
| `inventory_applied_at` | datetime | nullable |
| `created_at` | datetime | not null |

One report represents one supplier delivery. Partial deliveries are separate reports.

Indexes:
- purchase, submitted_by, status, submitted_at, delivery date.

### GoodsReceivingItem — new
| Column | Type | Constraints |
|---|---|---|
| `id` | integer PK | |
| `receiving_report_id` | integer FK | not null |
| `purchase_item_id` | integer FK `purchase_items.id` | not null |
| `product_id` | integer FK `products.id` | not null |
| `ordered_quantity` | integer | not null snapshot |
| `delivered_quantity` | integer | not null, `>= 0` |
| `accepted_quantity` | integer | not null, `>= 0` |
| `damaged_quantity` | integer | not null, `>= 0` |
| `rejected_quantity` | integer | not null, `>= 0` |
| `outstanding_quantity` | integer | stored snapshot or calculated |
| `batch_number` | varchar(50) | required when accepted quantity > 0 |
| `expiry_date` | date | nullable |
| `unit_cost` | numeric(10,2) | not null |
| `reason` | varchar/ text | required for damaged/rejected |

Constraints:
- `delivered_quantity = accepted_quantity + damaged_quantity + rejected_quantity`
- `outstanding_quantity = ordered_quantity - cumulative_delivered_quantity`
- accepted/damaged/rejected values cannot be negative.
- No duplicate report/item pair for the original report.

Indexes:
- receiving report, purchase item, product, batch number.

### GoodsReceivingCorrection — new
| Column | Type | Constraints |
|---|---|---|
| `id` | integer PK | |
| `original_report_id` | integer FK | not null |
| `corrected_by` | integer FK `users.id` | not null |
| `created_by_owner` | boolean | not null |
| `correction_reason` | text | not null |
| `status` | varchar(30) | `SUBMITTED`, `APPLIED`, `REJECTED` |
| `created_at` | datetime | not null |
| `applied_at` | datetime | nullable |

Preserve original report rows. Never overwrite or delete them.

### GoodsReceivingCorrectionItem — new
| Column | Type | Constraints |
|---|---|---|
| `id` | integer PK | |
| `correction_id` | integer FK | not null |
| `receiving_item_id` | integer FK | not null |
| `before_accepted_quantity` | integer | not null |
| `after_accepted_quantity` | integer | not null |
| `before_damaged_quantity` | integer | not null |
| `after_damaged_quantity` | integer | not null |
| `before_rejected_quantity` | integer | not null |
| `after_rejected_quantity` | integer | not null |
| `stock_movement_id` | integer FK `stock_movements.id` | nullable until applied |

Each accepted-quantity change creates exactly one compensating positive or negative `StockMovement`. Corrections to damaged/rejected quantities do not directly change stock; they update audit snapshots.

## SupplierPayment — new
| Column | Type | Constraints |
|---|---|---|
| `id` | integer PK | |
| `payment_number` | varchar(50) | unique |
| `supplier_id` | integer FK | not null |
| `purchase_id` | integer FK `purchases.id` | nullable for supplier-level unallocated payment |
| `supplier_invoice_id` | integer FK | nullable |
| `amount` | numeric(12,2) | not null, `> 0` |
| `payment_date` | date | not null |
| `payment_method` | varchar(30) | e.g. CASH, BANK, CARD, CHEQUE, DIGITAL |
| `reference_number` | varchar(100) | nullable/indexed |
| `recorded_by` | integer FK `users.id` | not null, Owner |
| `notes` | text | nullable |
| `created_at` | datetime | not null |

Indexes:
- supplier/payment date
- purchase, invoice
- reference number

Rule:
- `sum(posted purchase payments) <= purchase or invoice payable amount`, subject to whether overpayments are explicitly permitted.

Partial payment example:
- Purchase payable $1,000.
- Payment 1: $400.
- Payment 2: $350.
- Outstanding supplier balance: $250.

Full payment example:
- Purchase payable $1,000.
- Payment: $1,000.
- Outstanding: $0 and `payment_status=PAID`.

## SupplierInvoice — conditional new model

A separate `SupplierInvoice` is recommended when:
- one purchase order can receive multiple supplier invoice documents;
- invoices are split across deliveries;
- payments need invoice-level allocation.

Columns: invoice number, supplier, purchase FK nullable/required, invoice date, due date, taxable/total amount, status and timestamps.

It is not required if the project explicitly supports only one invoice per purchase order. The existing `Purchase.invoice_number` remains a compatibility field.

## Historical Purchase compatibility

Historical rows must remain unchanged:
- no automatic status backfill;
- no movement or batch recalculation;
- no requirement relationship generation;
- no received/damaged/rejected quantities inferred;
- existing `PurchaseItem.quantity` remains a historical quantity and can remain the `quantity` ordered in new rows.
- existing `approved_quantity` is approval metadata from the earlier workflow, not receiving accepted quantity.
- `PENDING_APPROVAL`/`APPROVED`/`REJECTED` do not create receiving reports.

Migration strategy:
- add nullable foreign keys and nullable fields;
- maintain existing status values;
- introduce new stage models without changing old purchase item columns;
- add feature-version/legacy view logic if UI must distinguish historical versus revised purchases.

## Transaction invariants

Receiving report submission:
1. validate report is pending and not inventory-applied;
2. validate quantities and line rules;
3. set or confirm report status;
4. create batches only for accepted quantities;
5. create positive stock movements;
6. set `inventory_applied=true`;
7. commit once.

Owner review:
- must not call inventory or batch services;
- may approve status and add an audit record.

Correction:
- create correction and compensating movements in one transaction;
- preserve original report fields.
