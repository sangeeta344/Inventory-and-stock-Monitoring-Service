# Implementation Roadmap

The roadmap is documentation-only. The revised workflow should be implemented incrementally after this architecture inspection.

## Phase 1: Role and Navigation Restructuring
- Required files: `base.html`, auth/dashboard routes, role decorators, staff/owner tests.
- Database changes: none required.
- Dependencies: existing role values and `role_required`.
- Risks: accidentally hiding but not blocking Staff actions; route decorators must remain authoritative.
- Testing: direct owner/staff HTTP requests to all sensitive routes, sidebar visibility checks, 403/redirect checks.

## Phase 2: Staff Stock Requirement Requests
- Required files: purchase route/template, purchase models, tests.
- Database changes: recommended `StockRequirement` and `StockRequirementItem`, or a clearly documented Purchase status stage if a smaller change is preferred.
- Dependencies: Product, Category, Staff user and existing AuditLog.
- Risks: mixing requirement and purchase stages in one `Purchase` record can corrupt historical semantics.
- Testing: Staff submit; duplicate barcode prevention; original quantities preserved; no inventory change; Staff history filter.

## Phase 3: Owner Request Review and Purchase Order Creation
- Required files: purchase routes/templates, new owner order form, purchase models.
- Database changes: request review fields and purchase-order relationship/status fields.
- Dependencies: Phase 2 requirement records and Supplier model.
- Risks: approved quantity must remain separate from original quantity; rejected requests must not create orders.
- Testing: approve, reject, quantity adjust with reason, request double-action prevention.

## Phase 4: Supplier and Purchase Management
- Required files: supplier routes/templates and purchase-order routes.
- Database changes: supplier may remain reused; add purchase-order identifier/status/invoice fields if needed.
- Dependencies: Supplier, StockRequirement, Product, PurchaseItem.
- Risks: supplier selection by Staff must be removed; partial deliveries must remain separate from purchase status.
- Testing: owner-only supplier/order CRUD, inactive supplier handling, purchase-order history.

## Phase 5: Staff Goods Receiving
- Required files: new receiving blueprint/routes/templates and receiving models.
- Database changes: `GoodsReceivingReport` and `GoodsReceivingItem`; optionally receiving status fields.
- Dependencies: approved purchase orders and inventory batch model.
- Risks: delivered, accepted, damaged and missing quantities must always reconcile: ordered = accepted + damaged + missing only if received quantities are complete.
- Testing: full and partial deliveries, batch/expiry/price entry, discrepancy validation.

## Phase 6: Receiving Reports and Automatic Inventory Updates
- Required files: receiving route, InventoryService, purchase routes, templates.
- Database changes: receiving report/status/reviewer/timestamp fields.
- Dependencies: InventoryBatch, StockMovement, PurchaseItem and FEFO.
- Risks: accepted inventory must increase exactly once; Staff report submission must be atomic; double submit must be blocked.
- Testing: transaction rollback, duplicate reports, damaged/missing no stock increase, batch creation and movement creation.

## Phase 7: Supplier Payment Management
- Required files: supplier payment route/templates, supplier detail view, analytics/report service.
- Database changes: `SupplierPayment` model and purchase/supplier relationships.
- Dependencies: Purchase total, receiving report, Supplier.
- Risks: payment cannot exceed unpaid balance unless policy explicitly allows overpayment; partial payment must retain history.
- Testing: full/partial payment, repeated payment, overpayment rejection, outstanding balance calculations.

## Phase 8: Staff Activity Audit
- Required files: employee activity route/template, AuditLog queries.
- Database changes: no required change for basic audit.
- Dependencies: existing `AuditLog` and role-based user data.
- Risks: general System Audit UI removal must not remove audit writes.
- Testing: filter by Staff, module and date; verify approval/receiving/payment actions appear.

## Phase 9: Dashboard and UI Improvements
- Required files: dashboard, staff landing page, purchase, receiving, supplier and payment templates/CSS.
- Database changes: none if metrics are queries.
- Dependencies: analytics and notification services.
- Risks: avoid expensive dashboard queries and keep metric definitions consistent.
- Testing: desktop/mobile layouts, table overflow, empty states, responsive navigation.

## Phase 10: Testing and Regression Verification
- Required files: focused Flask unittest/pytest tests and fixtures.
- Database changes: test migrations for SQLite and MySQL.
- Dependencies: existing billing, FEFO, expiry, return and report tests.
- Testing requirements:
  - Staff cannot create or edit Owner purchase orders.
  - Owner cannot perform Staff-only POS operations.
  - Requirement request remains pending and inventory-neutral.
  - Approval/rejection/adjustment audit is preserved.
  - Receiving report adds accepted quantity exactly once.
  - Damaged/missing quantities do not enter stock.
  - Partial deliveries remain separately tracked.
  - Duplicate receiving report/stock movement/payment operations are blocked.
  - Supplier balances equal invoice totals minus recorded payments.
  - Existing POS, FEFO, sales, returns, expiry and report behavior remains unchanged.

## Safest Implementation Order
1. Confirm role/navigation permissions.
2. Separate requirement data from purchase order data.
3. Implement purchase-order creation.
4. Add receiving report models and routes.
5. Add supplier payment models and routes.
6. Add staff activity UI and dashboard metrics.
7. Add procurement/payment reports and final regression tests.

The existing billing, sales, return, inventory batch, stock movement and FEFO modules should be reused and not replaced.

## Corrected Architecture Sequence

1. Add `StockRequirement` and `StockRequirementItem` before changing the existing purchase route.
2. Convert the existing `/purchases/new` workflow into a Staff-only requirement workflow, while moving purchase order creation to a new Owner-only workflow.
3. Modify `Purchase` only to add an optional approved requirement relationship and purchase-order lifecycle fields.
4. Add receiving report and receiving item models; do not overload `PurchaseItem` with delivered/damaged/rejected quantities.
5. Implement Staff report submission as the only accepted-quantity inventory update path.
6. Implement correction records and compensating stock movements before Owner review UI.
7. Implement `SupplierPayment` and optional `SupplierInvoice` after receiving and totals are stable.
8. Add staff activity and dashboards after procurement routes are complete.

The existing recent `PENDING_APPROVAL` purchase flow should be removed or renamed only after data migration rules are approved. It must not be interpreted as a requirement lifecycle automatically.
