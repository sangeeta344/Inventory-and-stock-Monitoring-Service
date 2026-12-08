# Final Implementation Plan

## Phase 1: Data model and migration design

Required files:
- `app/models/purchase.py`
- `app/models/user.py`
- `app/models/__init__.py`
- migration scripts or startup migration support
- model tests

Changes:
- add `StockRequirement` and `StockRequirementItem`;
- add `GoodsReceivingReport`, `GoodsReceivingItem`, correction models;
- add `SupplierPayment`;
- optionally add `SupplierInvoice`;
- add nullable `Purchase.stock_requirement_id`;
- add purchase order lifecycle fields while preserving legacy fields.

Unresolved decision:
- whether to store order balance on purchase or derive it only.
- whether to allow overpayments or reject them.
- whether Staff may correct submitted reports or only Owner may create corrections.

Testing:
- model constraints;
- unique index behavior;
- SQLite/MySQL migration execution;
- historical Purchase and PurchaseItem load with null new fields.

## Phase 2: Requirement workflow

Required files:
- purchase route and template split;
- new requirement route/blueprint;
- requirement templates;
- audit service;
- tests.

Owner and Staff behavior:
- Staff create/view own requirements;
- Owner approve/reject/modify quantities;
- inventory remains unchanged;
- no supplier or purchase order is created.

Risks:
- reuse of existing purchase route can mix lifecycle stages.
- old statuses must not be auto-mapped.

Testing:
- owner/staff permission checks;
- original vs approved quantity;
- adjustment reason;
- rejected request with reason;
- no stock/batch/movement writes.

## Phase 3: Purchase order creation

Required files:
- owner purchase order routes/templates;
- purchase model relationship;
- supplier routes.

Rules:
- link approved requirement through optional FK;
- preserve final ordered quantity in `PurchaseItem.quantity`;
- use supplier and invoice data.
- direct Owner orders are allowed.

Testing:
- requirement link;
- direct order;
- cancellation;
- partial receive status;
- no Staff access.

## Phase 4: Goods receiving

Required files:
- receiving blueprint/routes/templates;
- receiving models;
- InventoryService extension;
- purchase and InventoryBatch models.

Rules:
- Staff submits against purchase order;
- delivered equals accepted plus damaged plus rejected;
- outstanding equals ordered minus cumulative delivered;
- batch creation only for accepted quantity;
- submission transaction sets inventory_applied exactly once.

Testing:
- full and partial delivery;
- damage/rejection;
- duplicate submit;
- transaction rollback;
- FEFO batch uniqueness;
- stock movement values.

## Phase 5: Receiving corrections

Required files:
- correction models/routes/templates;
- correction InventoryService functions;
- audit log.

Rules:
- preserve original report and item snapshots;
- store before/after quantities;
- create compensating stock movement;
- no correction can be silently overwritten;
- Owner review cannot rerun original inventory logic.

Testing:
- accepted quantity increase/decrease;
- correction once;
- correction double-submit;
- damaged/rejected correction no stock movement except accepted changes.

## Phase 6: Owner receiving review

Required files:
- receiving report list/detail routes;
- dashboard cards;
- review template.

Rules:
- Owner read-only for stock after Staff submission;
- Owner may approve or require correction;
- report status is independent of inventory-applied status;
- all actions require audit log.

Testing:
- Owner review does not alter stock;
- no duplicate stock movement;
- correction-required report is not closed.

## Phase 7: Supplier payments

Required files:
- `SupplierPayment` model;
- payment route/template;
- supplier detail summary;
- report/export support.

Rules:
- Owner only;
- full or partial;
- payment reference;
- supplier invoice/purchase allocation;
- outstanding balance derived or audited.

Testing:
- $1,000 invoice + $400 + $350 = $250 outstanding;
- full payment $0 outstanding;
- duplicate payment reference policy;
- Staff/Cashier receives 403.

## Phase 8: Staff activity and navigation

Required files:
- `base.html`;
- employee activity route/template;
- dashboard routes/templates;
- audit log queries.

Rules:
- remove general System Audit navigation;
- add Staff Activity Owner view;
- optional My Activity for Staff;
- preserve backend AuditLog.

## Phase 9: Dashboard and reports

Required files:
- owner/staff dashboards;
- analytics/report services;
- templates/CSS.

Add metrics:
- pending requirements;
- open purchase orders;
- pending receiving reports;
- supplier balances;
- full/partial deliveries;
- low/expiry stock.

## Historical migration strategy

No database migration should:
- convert existing purchases to requirements;
- backfill `PENDING_APPROVAL`;
- regenerate inventory batches;
- infer received/damaged/rejected quantities;
- modify existing `PurchaseItem.quantity`.

New nullable fields and new tables must preserve existing rows.

The migration should:
- add nullable requirement link;
- add nullable order lifecycle fields;
- retain existing status/payment values;
- add indexes and foreign keys by validated dialect-specific scripts;
- add compatibility views in application code if old and new purchase records are mixed.

## Regression testing

Required suites:
- existing POS/checkout;
- FEFO and batch deduction;
- existing sales/returns;
- existing expiry/low-stock notifications;
- existing report/PDF/Excel exports;
- model creation and migrations;
- owner/staff route authorization.

Procurement tests:
- requirement does not change stock;
- approved quantity is separate from requested quantity;
- purchase order is linked only to approved requirement;
- full/partial delivery equations;
- accepted quantity updates stock once;
- damaged/rejected/missing quantities do not update stock;
- duplicate receiving report submission does not duplicate batch or stock;
- Owner review does not duplicate stock;
- correction creates compensating movement;
- original report remains unchanged;
- partial and full supplier payments calculate balances.

## Implementation dependencies

```text
Existing Product/Category
Existing Supplier
Existing InventoryBatch/StockMovement/FEFO
Existing AuditLog
        |
        v
StockRequirement
        |
        v
Approved requirement
        |
        v
Purchase/PurchaseItem
        |
        v
GoodsReceivingReport/GoodsReceivingItem
        |
        +--> accepted: InventoryBatch + StockMovement
        +--> damaged/rejected: audit only
        |
        v
Receiving correction
        |
        v
SupplierPayment + balance
```
