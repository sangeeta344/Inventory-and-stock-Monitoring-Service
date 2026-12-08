# API Documentation

Base URL: `http://localhost:5000` (all protected routes require `Authorization: Bearer <JWT>`).

## Health & Monitoring
- `GET /` — API service metadata
- `GET /api/health` — Liveness & AI mode status
- `GET /api/health/ready` — MySQL readiness check (`SELECT 1`)
- `GET /api/metrics` — Prometheus exposition metrics

## Shared Authentication (`/api/v1/auth`)
- `POST /api/v1/auth/login` — Login (`{ identifier, password, portal: "STORE" | "OWNER" }`) → `{ token, refreshToken, user }`
- `POST /api/v1/auth/refresh` — Refresh token rotation
- `POST /api/v1/auth/logout` — Revoke refresh token & record audit log
- `GET /api/v1/auth/me` — Current user profile
- `PUT /api/v1/auth/profile` & `PUT /api/v1/auth/password`

## Store Operations (`/api/v1/...`)
- `GET /api/v1/store/dashboard` — Store KPIs, 7-day sales chart, alerts, movements
- `GET /api/v1/store/reports` (`OWNER | ADMIN | STORE_MANAGER`) — Operational reports
- `GET|POST|PUT|DELETE /api/v1/categories`
- `GET|POST|PUT|DELETE /api/v1/products`, `GET /api/v1/products/barcode/:barcode`
- `GET /api/v1/inventory/batches`, `GET /api/v1/inventory/movements`, `POST /api/v1/inventory/adjust`, `POST /api/v1/inventory/scan-alerts`
- `GET|POST|PUT|DELETE /api/v1/suppliers`
- `GET|POST /api/v1/purchases`, `POST /api/v1/purchases/:id/receive`
- `POST /api/v1/billing/checkout`, `GET /api/v1/billing/sales`, `GET /api/v1/billing/sales/:invoiceNumber`
- `GET /api/v1/returns`, `GET /api/v1/returns/lookup/:invoiceNumber`, `POST /api/v1/returns`
- `GET|POST /api/v1/wastage`
- `GET /api/v1/employees`, `POST /api/v1/employees`, `PATCH /api/v1/employees/:id/toggle-status` (`OWNER | ADMIN`)
- `GET /api/v1/notifications`, `PATCH /api/v1/notifications/:id/read`, `PATCH /api/v1/notifications/read-all`
- `GET|PUT /api/v1/settings` (`PUT` restricted to `OWNER | ADMIN`)

## Owner Analytics & AI (`/api/owner/*` — `OWNER` Role Only)
- `GET /api/owner/dashboard` — Executive KPIs, 8 charts, financial formulas
- `GET /api/owner/sales-analytics` — Filtered sales, sorting, period comparison
- `GET /api/owner/profit-analytics` — Formal Income Statement, product/category profit
- `POST /api/owner/expenses`, `DELETE /api/owner/expenses/:id`
- `GET /api/owner/product-insights` — Rankings & deterministic findings
- `GET /api/owner/inventory-overview` — Valuation, low/out/expiring stock, reorder recommendations
- `GET /api/owner/expiry-analytics`, `GET /api/owner/wastage-analytics`
- `GET /api/owner/purchase-analytics` — Supplier spend & rising cost detection
- `GET /api/owner/employee-performance` — Staff bills & audit trail
- `GET /api/owner/reports` — All 10 Owner business reports
- `POST /api/owner/ai/chat`, `GET|DELETE /api/owner/ai/history`, `GET /api/owner/ai/insights`, `GET /api/owner/ai/summary`
- `GET|PUT /api/owner/settings`
