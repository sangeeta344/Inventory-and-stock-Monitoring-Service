# Smart Supermarket Management System: Feature Report

## 1. Project Overview

This repository is a Flask-based supermarket management and point-of-sale (POS) system. It combines role-based staff access, a camera or scanner billing terminal, FEFO inventory allocation, purchase approval, customer returns, financial analytics, and PDF/Excel reporting.

The application supports MySQL for normal operation and automatically falls back to a local SQLite database when MySQL is unavailable. The SQLite fallback is stored as `supermarket.db`.

## 2. Main Functional Areas

- Owner and cashier authentication.
- Owner-only dashboards and management pages.
- Cashier-only POS checkout and barcode operations.
- Product and category management.
- Supplier and purchase-request management.
- Owner approval or rejection of stock deliveries.
- FEFO batch inventory tracking and stock-movement auditing.
- Low-stock, out-of-stock, near-expiry, and expired-stock notifications.
- Resellable, damaged, and expired customer returns.
- Sales history and digital invoices.
- Profit-and-loss statements and product performance analysis.
- PDF and Excel exports.
- Staff, employee profiles, operating expenses, and audit logs.

## 3. Root and Startup Files

### `run.py`
- Creates the Flask application through `create_app()`.
- Creates database tables with `db.create_all()`.
- Automatically seeds a fresh database when no owner account exists.
- Reads `HOST`, `PORT`, and `DEBUG` from environment variables.
- Starts the Flask development server on `0.0.0.0:5000` by default.
- Prints the default owner and cashier setup information when the server starts.

### `README.md`
- Provides the project overview and technology stack.
- Documents the key POS, inventory, purchase, return, analytics, and reporting features.
- Contains setup instructions for MySQL and SQLite.
- Explains mobile camera testing and default login accounts.
- Documents the automated test command and test coverage.

### `requirements.txt`
- Declares the Python dependencies:
  - Flask and Flask extensions.
  - Flask-SQLAlchemy and Flask-Login.
  - PyMySQL and cryptography.
  - ReportLab and OpenPyXL.
  - python-dotenv.

### `.env.example`
- Supplies a template for secrets and store configuration.
- Includes MySQL credentials, database name, SQLite mode, and server/store values.
- Defines the default tax rate and store identity used on invoices.

### `.env`
- Holds the local environment configuration used by the running application.
- Should remain uncommitted and should not contain production secrets.

### `.gitignore`
- Excludes local and generated files from source control.
- Helps keep virtual environments, Python caches, environment files, uploads, logs, databases, and editor data out of Git.

### `schema.sql`
- Contains the complete MySQL database DDL for `smart_supermarket`.
- Defines InnoDB tables with primary, foreign, and selected index constraints.
- Covers users, employees, categories, products, suppliers, inventory batches, purchases, purchase items, sales, sale items, returns, return items, stock movements, expenses, notifications, and audit logs.
- Uses UTF-8 character settings and foreign-key checks.
- Provides a normalized schema for deployments that prefer manual database creation.

### `seed_data.py`
- Creates all tables if they do not already exist.
- Skips seeding when an owner account is already present.
- Seeds owner and two cashier accounts with hashed passwords.
- Creates employee records for all seeded users.
- Seeds product categories and supplier records.
- Seeds grocery, beverage, produce, cleaning, and personal-care products.
- Creates inventory batches with costs, quantities, and expiry dates.
- Includes near-expiry and ordinary stock examples for testing alerts and FEFO behavior.
- Creates initial financial and notification data where applicable.

### `supermarket.db`
- Local SQLite database used by the development/automatic-fallback configuration.
- Provides a usable database without requiring a running MySQL server.
- Stores all SQLAlchemy application records in one file.

## 4. Application Factory and Configuration

### `app/__init__.py`
- Creates the Flask application and loads `app/config.py`.
- Initializes Flask-SQLAlchemy and Flask-Login.
- Tests MySQL connectivity before use.
- Creates the MySQL database if it does not exist.
- Falls back to SQLite if MySQL cannot be reached.
- Safely adds missing purchase approval and quantity-adjustment columns to existing databases.
- Registers every application blueprint.
- Provides global Jinja context values such as store name, contact details, unread notification count, and latest notifications.
- Provides an authentication failure handler for normal pages and JSON API calls.

### `app/config.py`
- Loads environment variables with python-dotenv.
- Sets the Flask secret key.
- Builds a URL-encoded PyMySQL connection string.
- Uses special-character-safe database credentials.
- Selects SQLite directly when `USE_SQLITE=true`.
- Defines the SQLite fallback path.
- Configures SQLAlchemy connection recycling and pre-ping checks.
- Reads store name, address, phone, email, tax number, and default tax rate.

## 5. Database Models

### `app/models/__init__.py`
- Creates the shared SQLAlchemy database instance.
- Imports and re-exports all model classes.
- Acts as the central model registry for application code.

### `app/models/user.py`
- Defines `User`, with login identity, role, password hash, profile, status, and timestamps.
- Uses Flask-Login's `UserMixin`.
- Supports hashed password creation and verification with Werkzeug.
- Defines `is_owner` and `is_cashier` convenience properties.
- Serializes users through `to_dict()`.
- Defines `Employee` records linked one-to-one with users, including employee code, designation, salary, hire date, and emergency contact.
- Defines `AuditLog` records for user actions, modules, details, IP addresses, and timestamps.

### `app/models/product.py`
- Defines `Category`, including activation state and product relationships.
- Defines `Product`, including barcode, category, purchase/selling prices, stock, minimum stock, unit of measure, and description.
- Calculates low-stock, out-of-stock, and profit-margin properties.
- Defines `InventoryBatch` for supplier, purchase item, batch number, expiry date, unit cost, and remaining quantity.
- Calculates expired and near-expiry states.
- Defines `StockMovement` as the inventory audit trail, including positive and negative stock changes and operator identity.

### `app/models/supplier.py`
- Defines supplier contact, company, phone, email, address, and payment information.
- Tracks supplier activation and purchase history.
- Links suppliers to purchase records and inventory batches.

### `app/models/purchase.py`
- Defines `Purchase` headers with supplier, invoice, date, amount, payment status, approval status, approver, rejection reason, creator, and notes.
- Defines `PurchaseItem` line items with batch number, expiry date, requested quantity, approved quantity, adjustment reason, unit cost, and subtotal.
- Supports pending, approved, and rejected stock-request workflows.

### `app/models/sale.py`
- Defines `Sale` with invoice number, cashier, customer, subtotal, discount, tax, final amount, payment method, and status.
- Calculates total acquisition cost and gross profit for a sale.
- Defines `SaleItem` with product, batch, quantity, selling price, actual batch unit cost, and subtotal.
- Defines `Return` and `ReturnItem` records for refunds and returned quantities.
- Supports resellable, damaged, and expired return conditions.

### `app/models/expense.py`
- Defines categorized operating expenses such as rent, electricity, salary, maintenance, supplies, and other costs.
- Stores amount, expense date, notes, creator, and timestamps.

### `app/models/notification.py`
- Defines low-stock, out-of-stock, near-expiry, expired, and system notifications.
- Tracks read status, associated product, title, message, and creation time.

## 6. Services and Business Logic

### `app/services/auth_service.py`
- Implements `role_required(*allowed_roles)` for backend route authorization.
- Redirects unauthenticated users to login.
- Returns HTTP 403 for an authenticated user who lacks the required role.
- Provides `log_audit()` for immutable audit-log creation.
- Records remote IP address and safely rolls back failed audit writes.

### `app/services/inventory_service.py`
- Finds active, non-expired inventory batches using FEFO.
- Prioritizes non-expiring batches after dated batches.
- Returns batch allocations and unit costs for a required quantity.
- Prevents sales from consuming expired or insufficient stock.
- Deducts batch and product quantities transactionally.
- Logs every sale stock movement.
- Creates stock batches when purchases are approved.
- Restocks resellable returns and logs customer-return movements.
- Records damaged or expired returns as wastage without increasing sellable stock.
- Records manual damaged/spoiled stock removal.
- Creates low-stock and out-of-stock notifications.
- Scans for near-expiry and expired batches.
- Commits and de-duplicates unread system notifications.

### `app/services/billing_service.py`
- Generates unique `INV-YYYYMMDD-XXXX` invoice numbers.
- Looks up active products by exact barcode.
- Calculates sellable stock from non-expired active batches.
- Pre-validates cart quantities, product state, and stock.
- Allocates stock to each sale using FEFO.
- Creates the sale and item records.
- Calculates discount, tax, and final amount.
- Executes checkout atomically with commit or rollback.
- Preserves actual batch cost on each sale item for profit reporting.

### `app/services/analytics_service.py`
- Produces owner-dashboard KPIs.
- Calculates active product count, total stock, low/out-of-stock counts, expiry counts, supplier count, and recent sales.
- Calculates today's sales, monthly sales, and order count.
- Calculates month gross and net profit.
- Calculates sales and gross-profit chart points by day or month.
- Builds category revenue data for a donut chart.
- Ranks best-selling, highest-revenue, highest-profit, and slow-moving products.
- Builds a formal profit-and-loss statement.
- Separates gross revenue, customer returns, COGS, gross profit, wastage, expenses, and net profit.
- Supports product-wise profit, revenue, COGS, and margin breakdowns.

### `app/services/report_service.py`
- Generates styled PDF reports using ReportLab.
- Supports A4 and landscape A4 layouts.
- Generates styled Excel workbooks using OpenPyXL.
- Applies headers, borders, fill colors, and automatic column widths.
- Builds sales transaction reports.
- Builds active inventory reports.
- Builds low/out-of-stock reports.
- Builds batch expiry reports.

## 7. HTTP Routes and Controllers

### `app/routes/auth_routes.py`
- `/login`: authenticates by username or email, checks activation, creates a session, and records login audits.
- `/logout`: securely ends the session and records the logout.
- `/profile`: updates the current user's name, phone, and optional password.
- Redirects authenticated cashiers to POS and owners to the dashboard.

### `app/routes/dashboard_routes.py`
- `/`: role-aware root redirect.
- `/dashboard`: owner dashboard with KPIs, alerts, recent sales, slow movers, best sellers, and pending approvals.
- `/api/dashboard/charts`: provides Chart.js sales/profit and category data.
- Notification routes mark individual or all unread notifications as read.

### `app/routes/product_routes.py`
- Lists active or filtered products.
- Adds new products and initial catalog details.
- Edits product name, pricing, stock limit, unit, barcode, category, and status.
- Toggles product activation.
- Deletes products where the data model permits it.
- Manages category records and category activation.
- Uses owner/cashier role restrictions according to the operation.

### `app/routes/billing_routes.py`
- `/billing`: renders the cashier POS terminal.
- `/api/billing/product-lookup/<barcode>`: exact barcode lookup with stock data.
- `/api/billing/search-products`: live product-name/barcode search.
- `/api/billing/checkout`: validates and commits a JSON cart.
- `/billing/invoice/<invoice_number>`: renders a printable digital invoice.

### `app/routes/inventory_routes.py`
- Displays active FEFO batches and expiry status.
- Displays the complete stock-movement audit trail.
- Records manual damaged or expired wastage.
- Displays low-stock, out-of-stock, near-expiry, and expired alerts.
- All owner inventory operations are protected by role checks.

### `app/routes/supplier_routes.py`
- Lists and searches suppliers.
- Adds, edits, and activates/deactivates supplier records.
- Stores direct contact and payment-details information.
- Deletes suppliers where allowed by model relationships.

### `app/routes/purchase_routes.py`
- Lists purchase records and pending stock requests.
- Allows cashiers to submit stock requests.
- Keeps submitted stock out of inventory until approval.
- Restricts a cashier to viewing their own requests.
- Allows owners to inspect all stock requests.
- Lets owners approve quantities, change quantities with a required reason, receive stock, and create batches.
- Prevents duplicate approval side effects.
- Lets owners reject requests with a required rejection reason.

### `app/routes/return_routes.py`
- Lists processed customer returns.
- Searches a sale by invoice number.
- Calculates already-returned quantities and remaining return eligibility.
- Creates a return record for selected line items.
- Refunds at the original sold unit price.
- Applies resellable/restock or wastage behavior.
- Records the return and creates an audit entry.

### `app/routes/sales_routes.py`
- Lists completed sales for cashier or owner review.
- Displays invoice number, date, customer, payment method, item count, final amount, and cashier.

### `app/routes/analytics_routes.py`
- `/analytics/profit-loss`: owner P&L page with date filters and itemized product profit.
- `/analytics/products`: owner product-performance page with timeframe filters.
- Supports best-sellers, revenue, gross profit, and slow-mover views.

### `app/routes/expense_routes.py`
- Lists operating expenses.
- Adds expenses with category and date.
- Deletes expenses.
- Supplies expense data to P&L calculations.

### `app/routes/employee_routes.py`
- Lists owner-managed staff and employee details.
- Adds employee-backed cashier accounts.
- Toggles cashier activation instead of deleting the account.
- Displays audit logs and employee-related activity.
- Is restricted to the owner role.

### `app/routes/report_routes.py`
- `/reports`: renders the report export page and date controls.
- `/reports/export/<format_type>/<report_type>`: downloads a PDF or Excel report.
- Supports sales, inventory, low-stock, expiry, profit/loss, and best-sellers report types.

## 8. Templates

### `app/templates/base.html`
- Main layout shared by all authenticated pages.
- Defines the role-aware sidebar navigation.
- Includes Bootstrap 5, Bootstrap Icons, Inter font, Chart.js, and HTML5-QRCode.
- Defines notification dropdown, flash alerts, mobile sidebar, and light/dark theme switching.
- Stores theme preference in browser local storage.

### Authentication templates

- `app/templates/auth/login.html`: login form, username/email support, password field, remember-me option, and branded page styling.
- `app/templates/auth/profile.html`: profile editing, phone update, and optional password change.

### Dashboard template

- `app/templates/dashboard/index.html`: owner KPIs, sales charts, stock and expiry alerts, pending approvals, recent sales, and product performance.

### POS templates

- `app/templates/billing/index.html`: cashier cart, barcode input, camera controls, live search, product grid, tax/discount fields, payment options, and checkout actions.
- `app/templates/billing/invoice.html`: digital invoice, customer and payment details, sold items, totals, print layout, and browser print support.

### Product templates

- `app/templates/products/list.html`: product search/list table with stock and status indicators.
- `app/templates/products/form.html`: product and category creation/edit form with barcode, pricing, unit, stock limit, and descriptions.
- `app/templates/products/categories.html`: category list and category CRUD interface.

### Inventory templates

- `app/templates/inventory/index.html`: FEFO batch table with expiry, quantity, supplier, and batch-cost information.
- `app/templates/inventory/movements.html`: immutable-style stock-movement audit table.
- `app/templates/inventory/wastage.html`: manual wastage form and batch discard workflow.
- `app/templates/inventory/alerts.html`: consolidated low-stock, out-of-stock, near-expiry, and expired inventory alerts.

### Supplier template

- `app/templates/suppliers/index.html`: supplier directory with contact details, payment terms, activity status, and management controls.

### Purchase templates

- `app/templates/purchases/index.html`: purchase/pending-request list and status filters.
- `app/templates/purchases/form.html`: cashier stock request form with supplier, batch, expiry, quantity, and dynamic line items.
- `app/templates/purchases/view.html`: purchase details and owner approval/rejection controls.

### Sales template

- `app/templates/sales/index.html`: sales history, invoice lookup/listing, payment details, and transaction totals.

### Return templates

- `app/templates/returns/index.html`: processed return history.
- `app/templates/returns/form.html`: invoice lookup, original sale items, return quantities, conditions, refund calculations, and notes.

### Analytics templates

- `app/templates/analytics/profit_loss.html`: dated P&L statement with gross revenue, COGS, wastage, operating expenses, net profit, and product profits.
- `app/templates/analytics/products.html`: product rankings and sales performance for selectable periods.

### Finance and administration templates

- `app/templates/expenses/index.html`: expense list and categorized expense entry/deletion.
- `app/templates/employees/index.html`: staff directory, employee details, account state, and creation controls.
- `app/templates/employees/activity.html`: audit-log and user activity display.

### Reporting template

- `app/templates/reports/index.html`: report category selection, date controls, and PDF/Excel download links.

## 9. Static Assets

### `app/static/css/style.css`
- Defines the application's visual theme and responsive layout.
- Styles the desktop/mobile sidebar, top header, cards, tables, buttons, forms, POS cart, and notifications.
- Includes dark-mode-compatible variables and Bootstrap-style status colors.
- Provides print-oriented invoice styling and responsive breakpoints.

### `app/static/js/scanner.js`
- Defines `BarcodeScannerController`.
- Enumerates available cameras and supports an environment-facing/rear-camera default.
- Starts and stops HTML5-QRCode scanning.
- Supports EAN-13, EAN-8, UPC-A, UPC-E, Code 128, Code 39, and QR code formats.
- Prevents immediate duplicate scans with a 1.5-second cooldown.
- Provides synthesized Web Audio beep feedback.
- Displays useful HTTPS/localhost camera permission errors.

### `app/static/js/billing.js`
- Maintains the browser-side POS cart.
- Initializes the barcode scanner and manual barcode input.
- Implements debounced live product search.
- Adds, removes, increments, decrements, and validates cart quantities.
- Recalculates subtotal, discount, tax, and final amount.
- Sends checkout data to the JSON API.
- Handles loading, success, redirect, session-expiry, and server-error states.
- Uses HTML escaping and toast notifications.

### `app/static/js/dashboard.js`
- Fetches dashboard chart data from the API.
- Renders daily or monthly revenue/profit bar charts.
- Renders a category revenue doughnut chart.
- Recreates charts when period filters change.
- Formats tooltip values as currency.

## 10. Tests

### `tests/test_supermarket.py`
- Uses an isolated in-memory SQLite database.
- Tests password verification and owner/cashier role properties.
- Tests barcode lookup.
- Tests FEFO allocation across batches.
- Tests checkout, stock deduction, and stock-movement creation.
- Tests resellable and damaged customer returns.
- Tests profit and report-related services.

### `tests/test_routes.py`
- Tests unauthenticated route redirection.
- Tests owner and cashier route permissions.
- Tests product lookup and checkout APIs.
- Tests PDF and Excel download responses.
- Tests cashier product creation and pending purchase requests.
- Tests owner purchase approval, quantity adjustment, duplicate protection, rejection, and role restrictions.

## 11. Role and Permission Summary

| Feature | CASHIER | OWNER |
|---|---:|---:|
| Login/profile | Yes | Yes |
| POS and barcode billing | Yes | No |
| Sales history | Yes | Yes |
| Customer returns | Yes | No |
| Add products | Yes | Yes |
| Submit purchase requests | Yes | Yes |
| Approve/reject purchases | No | Yes |
| Inventory and FEFO batches | No | Yes |
| Wastage | No | Yes |
| Suppliers | No | Yes |
| Expenses | No | Yes |
| Employees/audit trail | No | Yes |
| Dashboard/analytics | No | Yes |
| PDF/Excel reports | No | Yes |

## 12. Key End-to-End Workflows

### Purchase Workflow
1. A cashier creates a purchase request with supplier, item, quantity, cost, batch, and expiry data.
2. The purchase remains `PENDING_APPROVAL`.
3. The product stock is not increased.
4. An owner approves or rejects the request.
5. Approval can adjust each delivered quantity but requires a reason if any quantity differs.
6. Approved quantities create inventory batches and stock movements in an atomic transaction.
7. Duplicate approval is blocked after the purchase changes status.

### POS Checkout Workflow
1. A cashier scans a barcode or searches for a product.
2. The cart validates stock quantity.
3. Discount and tax are calculated in the browser and revalidated by the server.
4. FEFO allocation chooses earliest expiring batches.
5. Sale and sale-item records are created.
6. Batch and product stock quantities are deducted.
7. Stock movements and stock alerts are updated.
8. The transaction is committed atomically and the invoice page opens.

### Customer Return Workflow
1. A cashier searches for the original invoice.
2. Returned quantities are limited to the units not already returned.
3. Each item is marked resellable, damaged, or expired.
4. Resellable items restore stock to the original batch or a return batch.
5. Damaged/expired items remain out of sellable stock and are recorded as wastage.
6. Refund, return, movement, and audit records are created together.

### Financial Reporting Workflow
1. Completed sales provide gross revenue and actual batch COGS.
2. Customer returns reduce net revenue.
3. Wastage movements provide spoilage and damage losses.
4. Operating expenses provide itemized cost deductions.
5. Product results show quantity, revenue, COGS, profit, and margin.
6. Owner reports export the resulting records as PDF or Excel.
