# Final Workflow Design

## 1. Staff identifies replenishment

Staff/Cashier checks inventory and stock alerts.

Staff creates `StockRequirement` rows with product and requested quantity.
No supplier, purchase order, invoice, batch or inventory quantity is involved.

## 2. Owner reviews requirement

Owner/Manager sees pending requirements.

Owner may:
- approve the original quantity;
- approve a modified quantity and provide adjustment reason;
- reject and provide rejection reason.

Original requested and approved quantities remain separate in `StockRequirementItem`.

## 3. Owner creates purchase order

Owner selects supplier and creates `Purchase` and `PurchaseItem` lines.

An approved requirement may be connected through `Purchase.stock_requirement_id`.
Direct purchase orders are allowed and remain unconnected.

`PurchaseItem.quantity` is the final ordered quantity.

## 4. Supplier delivery

Supplier is external and has no application account or payment function.

Staff receives against a purchase order. Each physical delivery creates a separate `GoodsReceivingReport`.

Partial deliveries are valid; one purchase order may have multiple reports.

## 5. Staff submits goods receiving report

For each order item, Staff records:
- ordered quantity;
- delivered quantity;
- accepted quantity;
- damaged quantity;
- rejected quantity;
- batch number;
- expiry date;
- unit cost;
- discrepancy reason where applicable.

Invariant:

```text
delivered = accepted + damaged + rejected
outstanding = ordered - cumulative delivered
```

Accepted quantities immediately update inventory during Staff report submission.
Damaged and rejected quantities do not increase stock.

## 6. Automatic inventory transaction

Within one database transaction:
- validate report and quantity equations;
- validate report has not already been applied;
- create one `InventoryBatch` for accepted quantity when applicable;
- create one positive `StockMovement`;
- increment `Product.current_stock`;
- set `inventory_applied=true`;
- preserve report state and audit log;
- commit once.

Owner review of the report does not add inventory again.

## 7. Corrections

The original receiving report is preserved.

A correction record stores:
- original report/item reference;
- corrected by;
- before/after quantities;
- correction reason;
- timestamp.

If accepted quantity decreases or increases, the system creates a compensating stock movement and updates aggregate stock exactly once.

Owner review can mark a report as requiring correction, but the correction itself must use a transaction and audit trail.

## 8. Owner reviews report

Owner inspects:
- invoice and supplier;
- purchase order;
- Staff submitter;
- batch/expiry details;
- accepted/damaged/rejected quantities;
- outstanding quantities;
- delivery discrepancies.

Owner may approve/reject/return the report for correction.
No inventory update is repeated by Owner review.

## 9. Supplier payment

Only Owner records `SupplierPayment`.

The system supports:
- full payment;
- partial payment;
- payment method/reference;
- purchase or invoice allocation;
- payment history.

Outstanding balance:

```text
outstanding balance = payable amount - sum(recorded posted payments)
```

Staff and suppliers have no payment routes.

## Full and partial delivery examples

### Full delivery
- Ordered: 100
- Delivered: 100
- Accepted: 96
- Damaged: 3
- Rejected: 1
- Outstanding: 0
- Added to inventory: 96

### Partial delivery
- Ordered: 100
- First report delivered: 60
- Accepted: 55
- Damaged: 3
- Rejected: 2
- Outstanding after first report: 40
- Second report delivered: 40
- Accepted: 38
- Damaged: 2
- Rejected: 0
- Outstanding after second report: 0
- Total accepted inventory: 93

The delivered equation holds for every report.

## Partial and full payment examples

### Partial
- Payable: $1,000
- Payment 1: $400
- Payment 2: $350
- Outstanding: $250

### Full
- Payable: $1,000
- Payment: $1,000
- Outstanding: $0

## Historical workflow compatibility

Existing Purchase records are not migrated into requirements, purchase orders or receiving reports.
Historical purchase status remains unchanged.
Historical purchase items remain historical order/receipt records.
The revised UI can label legacy records and use receiving models only for new reports.
