# Role and Route Mapping

## Route Legend
- **Actual** means the route exists and permission decorator was inspected.
- **Required** is for the revised role model.

## Owner/Manager Routes

| Page/action | Method | URL | Function/Blueprint | Current permission | Required permission | Required modification |
|---|---|---|---|---|---|---|
| Dashboard | GET | `/` | `root/dashboard.dashboard_bp` | login redirect | Owner | No major route change; add pending requests, reports, receiving reports and supplier balance cards. |
| Dashboard | GET | `/dashboard` | `index.dashboard_bp` | OWNER | OWNER | Reuse; remove cashier operations. |
| Chart API | GET | `/api/dashboard/charts` | `chart_data.dashboard_bp` | OWNER | OWNER | Reuse. |
| Product catalog | GET | `/products` | `list_products.product_bp` | OWNER,CASHIER | Owner read | Owner retain monitoring; editing should be controlled. |
| Inventory batches | GET | `/inventory` | `index.inventory_bp` | OWNER | OWNER/STAFF read | Add Staff read access. |
| Stock movements | GET | `/inventory/movements` | `movements.inventory_bp` | OWNER | Owner all; Staff own | Add Staff filtered mode. |
| Wastage | GET/POST | `/inventory/wastage` | `wastage.inventory_bp` | OWNER | Owner/Staff receiving context | Staff damage recording and existing owner wastage may both use. |
| Alerts | GET | `/inventory/alerts` | `alerts.inventory_bp` | OWNER | OWNER/STAFF | Share route permission. |
| Supplier list | GET | `/suppliers` | `index.supplier_bp` | OWNER | OWNER | Reuse. |
| Add supplier | POST | `/suppliers/add` | `add_supplier.supplier_bp` | OWNER | OWNER | Reuse. |
| Edit supplier | POST | `/suppliers/edit/<id>` | `edit_supplier.supplier_bp` | OWNER | OWNER | Reuse. |
| Delete supplier | POST | `/suppliers/delete/<id>` | `delete_supplier.supplier_bp` | OWNER | OWNER | Reuse soft-deactivation behavior. |
| Purchase list | GET | `/purchases` | `index.purchase_bp` | OWNER,CASHIER | OWNER/STAFF filtered | Split requirement/order/receiving views. |
| Purchase detail | GET | `/purchases/view/<id>` | `view_purchase.purchase_bp` | OWNER,CASHIER | Owner all; Staff own | Add receiving and payment sections. |
| Approve stock request | POST | `/purchases/<id>/approve` | `approve_purchase.purchase_bp` | OWNER | OWNER | Reuse quantity review only for requirement stage; rename/document stage-specific status. |
| Reject stock request | POST | `/purchases/<id>/reject` | `reject_purchase.purchase_bp` | OWNER | OWNER | Reuse. |
| Purchase order creation | GET/POST | `/purchases/new` | `new_purchase.purchase_bp` | CASHIER currently | OWNER | Significant permission/workflow change. Staff should no longer use this route for supplier/invoice purchase data. |
| Expenses | GET | `/expenses` | `index.expense_bp` | OWNER | OWNER | Reuse. |
| Add expense | POST | `/expenses/add` | `add_expense.expense_bp` | OWNER | OWNER | Reuse. |
| Delete expense | POST | `/expenses/delete/<id>` | `delete_expense.expense_bp` | OWNER | OWNER | Reuse. |
| Staff accounts | GET | `/employees` | `index.employee_bp` | OWNER | OWNER | Reuse. |
| Add Staff | POST | `/employees/add` | `add_employee.employee_bp` | OWNER | OWNER | Reuse. |
| Toggle Staff | POST | `/employees/toggle-status/<id>` | `toggle_status.employee_bp` | OWNER | OWNER | Reuse and retain self-deactivation prevention. |
| System/Staff activity | GET | `/employees/activity` | `activity_logs.employee_bp` | OWNER | OWNER | Must move UI from general System Audit to Staff Activity with individual filtering. |
| Profit/loss | GET | `/analytics/profit-loss` | `profit_loss.analytics_bp` | OWNER | OWNER | Reuse. |
| Product analytics | GET | `/analytics/products` | `products_analysis.analytics_bp` | OWNER | OWNER | Reuse. |
| Reports | GET | `/reports` | `index.report_bp` | OWNER | OWNER | Reuse and add procurement/payment reports. |
| Export report | GET | `/reports/export/<format>/<type>` | `export_report.report_bp` | OWNER | OWNER | Reuse. |
| Sales records | GET | `/sales` | `index.sales_bp` | shared login | OWNER all/STAFF own | Existing function filters by role. Reuse. |
| Notifications | POST | `/notifications/mark-read/<id>` | `mark_notification_read.dashboard_bp` | login only | OWNER/STAFF | Add role/data scoping if notifications become role-specific. |
| Clear notifications | POST | `/notifications/mark-all-read` | `mark_all_notifications_read.dashboard_bp` | login only | OWNER/STAFF | Reuse. |
| Profile | GET/POST | `/profile` | `profile.auth_bp` | login | OWNER/STAFF | Reuse. |
| Receiving report review | not implemented | proposed `/receiving-reports`, detail/approve | none | none | OWNER | New routes required. |
| Supplier payment | not implemented | proposed `/supplier-payments` | none | none | OWNER | New routes required. |

## Staff/Cashier Routes

| Page/action | Method | URL | Function/Blueprint | Current permission | Required permission | Required modification |
|---|---|---|---|---|---|---|
| POS | GET | `/billing` | `pos.billing_bp` | CASHIER | CASHIER | Reuse. |
| Barcode lookup | GET | `/api/billing/product-lookup/<barcode>` | `lookup_barcode.billing_bp` | CASHIER | CASHIER | Reuse. |
| Product search | GET | `/api/billing/search-products` | `search_products.billing_bp` | CASHIER | CASHIER | Reuse. |
| Checkout | POST | `/api/billing/checkout` | `checkout.billing_bp` | CASHIER | CASHIER | Reuse; preserve atomic FEFO. |
| Invoice | GET | `/billing/invoice/<invoice_number>` | `view_invoice.billing_bp` | login currently | CASHIER/OWNER view | Preserve cashiers own sale restriction if invoice authorization is added. |
| Sales | GET | `/sales` | `index.sales_bp` | login | CASHIER/OWNER | Reuse existing own-sales filter. |
| Returns list/search/process | GET/POST | `/returns`, `/returns/search-sale`, `/returns/new` | `return_bp` | CASHIER | CASHIER | Reuse. |
| Product catalog/search | GET | `/products` | `list_products.product_bp` | OWNER,CASHIER | OWNER/STAFF | Reuse shared route. |
| Register product | GET/POST | `/products/add` | `add_product.product_bp` | CASHIER | CASHIER/STAFF | Reuse. |
| Edit product | GET/POST | `/products/edit/<id>` | `edit_product.product_bp` | OWNER | Decide policy | Requirement says Staff register/manage products; revise permission/policy before implementation. |
| Delete product | POST | `/products/delete/<id>` | `delete_product.product_bp` | OWNER | Decide policy | Likely Owner retention or Staff deactivate only. |
| Categories | GET/POST | `/categories` | `categories.product_bp` | OWNER | CASHIER/STAFF | Move/add Staff permission while preserving Owner if approved. |
| Stock requirement submit | GET/POST | `/purchases/new` | `new_purchase.purchase_bp` | CASHIER | CASHIER | Replace supplier/invoice/batch receiving form with requirement form. |
| Request history | GET | `/purchases` | `index.purchase_bp` | OWNER,CASHIER | CASHIER own/Owner all | Reuse as filtered stage-specific history. |
| Request detail | GET | `/purchases/view/<id>` | `view_purchase.purchase_bp` | OWNER,CASHIER own | CASHIER own/Owner all | Reuse for own request details. |
| Inventory view | GET | `/inventory` | `index.inventory_bp` | OWNER | CASHIER/STAFF | Add permission only. |
| Alerts | GET | `/inventory/alerts` | `alerts.inventory_bp` | OWNER | CASHIER/STAFF | Add permission only. |
| Goods receiving | not implemented | proposed `/purchase-orders/<id>/receive` | none | none | CASHIER/STAFF | New route. |
| Receiving report | POST | proposed `/receiving-reports/<id>/submit` | none | none | CASHIER/STAFF | New route. |
| Profile | GET/POST | `/profile` | `profile.auth_bp` | login | CASHIER/STAFF | Reuse. |
| Own activity | not implemented | proposed `/my-activity` | none | none | CASHIER/STAFF own | Optional; backend AuditLog is sufficient currently. |

## Proposed Navigation

### Owner
- Dashboard
- Inventory Overview
- Stock Requests
- Purchase Orders
- Goods Receiving Reports
- Suppliers
- Supplier Payments
- Inventory/Expiry Alerts
- Stock Movements
- Sales
- Returns
- Reports
- Analytics
- Staff Accounts
- Staff Activity
- Profile

### Staff
- Dashboard/POS
- Inventory
- Stock Alerts
- Stock Requirement Requests
- Receive Against Purchase Order
- Receiving Reports
- Products
- Categories
- Barcode Search
- Billing/POS
- Sales
- Returns
- My Requests
- My Activity (optional)
- Profile

Remove from Staff navigation: suppliers, purchase-order creation, supplier payments, system audit, owner analytics/financial reports.

Remove **System Audit Trail** from all navigation. Use **Staff Activity** for the Owner and a filtered own-history page for Staff only if required.

## Corrected Permission Model (Authoritative)

The database role values remain `OWNER` and `CASHIER`. “Owner/Manager” and “Staff/Cashier” are presentation terminology.

- Staff/Cashier may create and view `StockRequirement` records.
- Staff/Cashier may not create or modify `Purchase` purchase orders.
- Staff/Cashier may not record supplier payments.
- Staff/Cashier may create goods receiving reports against approved purchase orders.
- Staff/Cashier may not approve their own receiving report or alter accepted inventory outside the submission transaction.
- Owner/Manager may approve/reject requirements and create purchase orders.
- Owner/Manager may review receiving reports but never process inventory again during review.
- Owner/Manager may record full/partial supplier payments.
- Owner/Manager may view complete staff activity and all procurement/audit records.
