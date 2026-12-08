# Testing & Quality Assurance Report

## Automated Tests Executed & Observed Passing

### 1. Backend Unit, API, Business Logic & Security Suite (`cd backend && npm test`)
- **Result:** **23 / 23 tests passed** (using Node.js built-in test runner `node --test tests/*.test.js` with in-memory Express request dispatching and mocked Prisma delegates).
- **Verified Suites:**
  - `phase2.test.js`: `/api/health` status & secret non-exposure, `401` unauthenticated guard, `403` role guard on `/api/owner/*`, Owner portal login restriction, date range resolution, deterministic AI fallback accuracy, sliding-window `429` rate limiting.
  - `phase3.test.js`: `GET /` metadata, 4-role matrix (`OWNER`, `ADMIN`, `STORE_MANAGER`, `CASHIER`) across `STORE` vs `OWNER` portals, SHA-256 refresh token rotation, token reuse family revocation, logout revocation.
  - `phase4.test.js`: FEFO earliest non-expired batch selection & expired stock exclusion (`computeFefoAllocations`), role-based discount caps (`CASHIER` 5%, `STORE_MANAGER` 25%), Store RBAC restrictions, EAN-13 check-digit generation.
  - `phase6.test.js`: Accounting formulas (`Net Revenue`, `Gross Profit`, `Net Profit`, `Margin %`), period-over-period revenue comparison (`INCREASE` / `DECREASE`), `403` blocks on `/api/owner/sales-analytics`, `/profit-analytics`, `/product-insights`, `/expenses`.
  - `phase7_10.test.js`: `/api/metrics` Prometheus format & secret non-exposure, `/api/health/ready` (`200` vs `503`), Phase 7–8 `403` RBAC enforcement, `employeePerformance` exclusion of `passwordHash` & `salary`, distributed `JobLock` duplicate-execution prevention, AI input validation.

### 2. Frontend Unit Tests & Production Builds
- **Owner Website (`cd owner-website && npm test && npm run build`):**
  - Formatter unit tests: **1 / 1 passed**.
  - Vite production build: **Passed** (`2138` modules bundled).
- **Store Website (`cd store-website && npm test && npm run build`):**
  - Currency formatter unit tests: **1 / 1 passed**.
  - Vite production build: **Passed** (`2165` modules bundled).

### 3. End-to-End Browser & Live MySQL Integration Suite
- Playwright E2E specification created at `tests/e2e/supermarket.spec.js` covering cross-portal RBAC, Owner Dashboard + AI Assistant, and Store POS barcode checkout.
- *Note:* Live MySQL integration, Docker Compose multi-container boot, and Playwright browser runs depend on a running MySQL/Docker environment on the target host (`npx playwright test tests/e2e/supermarket.spec.js`).
