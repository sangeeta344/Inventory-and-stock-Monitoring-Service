# Database Design (MySQL + Prisma ORM)

The shared schema in `backend/prisma/schema.prisma` defines **24 normalized MySQL models** inside a single database (`smart_supermarket`).

## Core Entity Groups

1. **Identity, RBAC & Audit:**
   - `roles` (`OWNER`, `ADMIN`, `STORE_MANAGER`, `CASHIER` + JSON `permissions`)
   - `users` (hashed password `bcrypt`, `role_id` FK, `is_active`, `last_login_at`)
   - `refresh_tokens` (SHA-256 `token_hash`, `portal`, `expires_at`, `revoked_at` for token rotation & reuse detection)
   - `audit_logs` (immutable action/module/IP trail)
2. **Catalog & Suppliers:**
   - `categories`, `suppliers`, `products` (`product_code`, unique `barcode`, `purchase_price`, `selling_price` as `DECIMAL(12,2)`, `available_quantity`, `min_stock_quantity`, `tax_rate`, `image_url`)
3. **FEFO Batch Inventory & Movements:**
   - `product_batches` (`batch_number`, `product_id`, `supplier_id`, `purchase_item_id`, `quantity_received`, `quantity_remaining`, `unit_cost`, `purchase_date`, `expiry_date`, `status`: `ACTIVE | DEPLETED | EXPIRED | QUARANTINED`, unique `(product_id, batch_number)`)
   - `stock_movements` (immutable ledger: `PURCHASE_RECEIPT`, `SALE`, `CUSTOMER_RETURN`, `DAMAGE_WASTAGE`, `EXPIRED_WASTAGE`, `SPOILED_WASTAGE`, `MANUAL_ADJUSTMENT`)
4. **Purchases, Sales, Payments, Returns & Wastage:**
   - `purchases` (`ORDERED | PARTIALLY_RECEIVED | RECEIVED | CANCELLED`) & `purchase_items` (`quantity`, `received_quantity`, `batch_number`, `expiry_date`, `unit_price`, `subtotal`)
   - `sales`, `sale_items` (stores batch `unit_cost` for accurate COGS), `payments` (`CASH | CARD | UPI | DIGITAL`)
   - `returns` & `return_items` (`RESELLABLE | DAMAGED | EXPIRED`)
   - `wastage` (`DAMAGED | SPOILED | EXPIRED | OTHER`, `unit_cost`, `total_loss`, `source`: `MANUAL | RETURN`)
5. **Financials, Notifications, AI & Background Jobs:**
   - `expenses` (`RENT | ELECTRICITY | SALARY | MAINTENANCE | SUPPLIES | OTHER`)
   - `notifications` (`dedup_key`, `is_resolved`, `audience`: `ALL | STORE | OWNER`, `product_id`, `batch_id`)
   - `store_settings` (single-row config: `default_tax_rate`, `cashier_max_discount_pct`, `manager_max_discount_pct`, `expiry_alert_days` JSON)
   - `ai_conversations`, `ai_messages`
   - `job_execution_logs`, `job_locks` (prevents duplicate scheduled jobs across multiple backend pods)
