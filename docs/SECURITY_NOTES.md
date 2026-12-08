# Security Notes

1. **Authentication & Session Security:**
   - Passwords hashed with `bcryptjs` (`10` salt rounds); `passwordHash` is never returned in API responses.
   - Short/configured-TTL JWT access tokens paired with SHA-256 hashed `RefreshToken` rotation (`POST /api/v1/auth/refresh`) and reuse detection (revokes all active tokens for that user if a revoked token is replayed).
   - Password updates automatically revoke active refresh tokens.
2. **Backend Role-Based Access Control (`authorize()`):**
   - Every `/api/owner/*` endpoint requires `authenticate` + `ownerOnly` (`403 FORBIDDEN` for `ADMIN`, `STORE_MANAGER`, `CASHIER`).
   - Store operational endpoints enforce `ADMIN`, `STORE_MANAGER`, and `CASHIER` permissions on the server—never relying solely on frontend sidebar hiding.
   - Role-based POS discount caps enforced server-side against `StoreSetting`.
3. **AI Business Assistant Safety:**
   - `GEMINI_API_KEY` is stored strictly in `backend/.env` / Kubernetes `Secret`—never exposed in React builds or `/api/health`.
   - The LLM never receives database credentials, never generates or runs SQL, and cannot mutate inventory, prices, purchases, or sales. It only reads a controlled, owner-scoped JSON snapshot from `ownerService.getControlledAiBusinessContext()`.
   - Rate limited (`AI_RATE_LIMIT_PER_MIN`, default `20/min`) and validated via Zod.
4. **Transport, Headers & Data Hygiene:**
   - `helmet` security headers, explicit `CORS_ORIGINS` allowlist, Zod input validation, Prisma parameterized queries (SQL injection protection), and sanitized error responses (`errorHandler.js` never leaks internal file paths or stack traces in production).
   - `.gitignore` excludes `.env`, `backend/.env`, `store-website/.env`, and `owner-website/.env`.
