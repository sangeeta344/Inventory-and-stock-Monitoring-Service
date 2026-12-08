# Project Architecture

## High-Level Diagram

```text
  +--------------------------+        +-----------------------------+
  | Website 1: store-website |        | Website 2: owner-website    |
  | React + Vite (Port 5173) |        | React + Vite (Port 5174)    |
  +------------+-------------+        +--------------+--------------+
               |  HTTPS/REST + Socket.IO             |
               +------------------+------------------+
                                  |
                                  v
            +-------------------------------------------+
            | Shared Backend (backend/, Port 5000)      |
            | Express.js + JWT RBAC + Prisma + SocketIO |
            | + Gemini AI Service + Job Scheduler       |
            +---------------------+---------------------+
                                  |
                  +---------------+---------------+
                  |                               |
                  v                               v
       +--------------------+         +------------------------+
       | MySQL 8 Database   |         | Google Gemini API      |
       | (smart_supermarket)|         | (gemini-2.5-flash)     |
       +--------------------+         +------------------------+
```

## Shared-Backend Design Principles
1. **Single Source of Truth:** Both websites share one Express backend and one MySQL schema (`backend/prisma/schema.prisma`). No operational tables or business logic are duplicated.
2. **Domain Separation by RBAC:**
   - `/api/v1/*` routes serve Website 1 operations (`OWNER`, `ADMIN`, `STORE_MANAGER`, `CASHIER`).
   - `/api/owner/*` routes serve Website 2 exclusively and enforce `authorize('OWNER')`.
3. **Real-Time Synchronization:** Socket.IO authenticates clients via JWT and routes events to `owner`, `store`, and `all` rooms. Any sale, purchase receipt, wastage disposal, or alert scan in Website 1 immediately pushes updates to Website 2.
4. **AI Isolation:** `GEMINI_API_KEY` stays strictly on the backend. The AI service receives only read-only business snapshots produced by `ownerService.getControlledAiBusinessContext()`.
