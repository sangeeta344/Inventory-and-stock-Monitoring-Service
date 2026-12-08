# User Guide

## Website 1: Store Management (`http://localhost:5173`)
1. **Sign In:** Log in as `admin1`, `manager1`, `cashier1`, or `owner` (default seed password: `Supermarket@123`).
2. **Add & Manage Products:** Open **Products & Categories** → click **Add Product**, enter details, click **Gen** for an EAN-13 barcode, optionally upload an image and opening batch expiry date.
3. **Purchase Orders & Receiving:** Open **Suppliers** to add vendors, then **Purchases** → **New Purchase Order**. Orders remain `ORDERED` without inflating stock until you click **Receive** (full or partial).
4. **POS Billing (FEFO):** Open **POS & Billing**, scan with **Camera Scan** or type/scan a barcode (e.g. `8901234567890`), adjust quantities, apply permitted discounts, select payment method, and complete checkout to deduct the earliest non-expired batch and print the invoice.
5. **Inventory, Expiry, Returns & Wastage:** Monitor FEFO batches, run **Scan Alerts**, process customer returns (`RESELLABLE` restocks; `DAMAGED`/`EXPIRED` routes to wastage), and record manual wastage.

## Website 2: Owner Dashboard & AI Assistant (`http://localhost:5174`)
1. **Sign In:** Log in exclusively with an `OWNER` account (`owner` / `Supermarket@123`). Cashiers and managers are blocked (`403`).
2. **Executive Dashboard & Analytics:** Filter by Today, Yesterday, Last 7/30 Days, This/Last Month, or Custom Range across Dashboard, Sales Analytics (including period comparisons & CSV/Print), Profit Analytics (with Income Statement & Operating Expenses CRUD), Product Insights, Inventory Overview, Expiry & Wastage, Purchase Analytics, and Employee Activity.
3. **AI Business Assistant:** Open **AI Business Assistant**, click a suggested question or type your own (e.g., *"Which products should I reorder?"* or *"What is my net profit this month?"*), or switch to **Business Recommendations** for prioritized operational advice.
4. **Reports & Settings:** Open **Reports** for all 10 business reports + AI summary, and **Settings** to manage your profile, password, and shared store configuration.
