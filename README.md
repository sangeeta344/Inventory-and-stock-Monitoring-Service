# Smart Supermarket Management System

A full-stack, AI-powered **Smart Supermarket Management System** built with **two independent React + Vite + Tailwind CSS websites**, **one shared Node.js + Express + Prisma + Socket.IO backend**, **one shared MySQL 8 database**, **Gemini AI Business Assistant**, and **Docker, Kubernetes, Prometheus/Grafana, and Jenkins CI/CD**.

---

## System Components

| Component | Path | Default Port | Target Users |
| :--- | :--- | :--- | :--- |
| **Website 1: Store Management & POS** | `store-website/` | `5173` | Owner, Admin, Store Manager, Cashier |
| **Website 2: Owner Dashboard & AI Assistant** | `owner-website/` | `5174` | Supermarket Owner (`OWNER` only) |
| **Shared REST API & Socket.IO Backend** | `backend/` | `5000` | Serves both Website 1 and Website 2 |
| **Shared MySQL 8 Database** | Docker `mysql` | `3307` (host) / `3306` (internal) | Single normalized Prisma schema |
| **Prometheus & Grafana** | `docker/` | `9090` / `3001` | Operational metrics & dashboards |
| **Legacy Flask Reference** | `app/` | `5000` | Preserved prototype (`docker-compose.legacy.yml`) |

---

## Key Capabilities

- **Store Operations (Website 1):** POS Billing with camera/USB barcode scanning, automatic **FEFO** batch selection, strict expired-stock blocking, multi-batch inventory, configurable expiry & low-stock alerts, purchase order `ORDERED` → `RECEIVED` workflow, suppliers, customer returns (`RESELLABLE` vs `DAMAGED`/`EXPIRED` wastage separation), wastage, operational reports, employee management, and store settings.
- **Owner Analytics & AI (Website 2):** Executive KPI dashboard (10+ KPIs, 8 charts, date presets), Sales Analytics with period comparisons, Profit Analytics with formal Income Statement & Expenses CRUD, Product Insights, Inventory Overview, Expiry & Wastage Analytics, Purchase Analytics, Employee Performance & Audit Logs, Real-Time Notifications, 10 Business Reports, and **Gemini `gemini-2.5-flash` AI Business Assistant** with deterministic offline fallback.
- **DevOps & Observability:** Multi-stage Dockerfiles, `docker-compose.yml` (with Prometheus & Grafana), Kubernetes `k8s/` base + `local`/`cloud` overlays (MySQL StatefulSet + PVC + backup CronJob + HPA + Ingress), and `jenkins/Jenkinsfile`.

---

## Quick Start with Docker Compose (Recommended)

1. Ensure **Docker Desktop** is running and ports `5000`, `5173`, `5174`, `9090`, `3001`, and `3307` are free.
2. Create root `.env` from `.env.example` and set `MYSQL_PASSWORD`, `MYSQL_ROOT_PASSWORD`, `JWT_SECRET`, and optionally `GEMINI_API_KEY`:
   ```powershell
   Copy-Item .env.example .env
   ```
3. Build and start all 6 containers:
   ```powershell
   docker compose up -d --build
   ```
4. Seed demo users & sample inventory (first run only):
   ```powershell
   docker compose exec -e ALLOW_SEED_IN_PROD=true backend npm run prisma:seed
   ```
5. Open the applications:
   - **Website 1 (Store & POS):** [http://localhost:5173](http://localhost:5173)
   - **Website 2 (Owner & AI):** [http://localhost:5174](http://localhost:5174)
   - **Backend Health:** [http://localhost:5000/api/health](http://localhost:5000/api/health)
   - **Prometheus:** [http://localhost:9090](http://localhost:9090)
   - **Grafana:** [http://localhost:3001](http://localhost:3001) (default user `admin`, password from `GRAFANA_ADMIN_PASSWORD` in `.env` or `change_grafana_password`)

### Seeded Demo Accounts (Default Password: `Supermarket@123`)
- `owner` (`OWNER`) — Website 1 & Website 2
- `admin1` (`ADMIN`), `manager1` (`STORE_MANAGER`), `cashier1`, `cashier2` (`CASHIER`) — Website 1 only

---

## Quick Start (Local Development Without Docker)

1. Configure `backend/.env`, `store-website/.env`, and `owner-website/.env` from their `.env.example` files.
2. Push schema, seed MySQL, and start the backend:
   ```powershell
   cd backend
   npx prisma generate
   npx prisma db push
   npm run prisma:seed
   npm run dev
   ```
3. Start both frontends in separate terminals:
   ```powershell
   cd store-website && npm run dev   # http://localhost:5173
   cd owner-website && npm run dev   # http://localhost:5174
   ```

---

## Running Tests & CI/CD

```powershell
cd backend && npm test
cd ..\owner-website && npm test && npm run build
cd ..\store-website && npm test && npm run build
```

For Jenkins CI/CD setup, see [docs/JENKINS_CICD_GUIDE.md](docs/JENKINS_CICD_GUIDE.md).

---

## Documentation Index

- [Project Architecture](docs/PROJECT_ARCHITECTURE.md)
- [Database Design](docs/DATABASE_DESIGN.md)
- [API Documentation](docs/API_DOCUMENTATION.md)
- [Installation Guide](docs/INSTALLATION_GUIDE.md)
- [Docker Guide](docs/DOCKER_GUIDE.md)
- [Kubernetes Guide](docs/KUBERNETES_GUIDE.md)
- [Jenkins CI/CD Guide](docs/JENKINS_CICD_GUIDE.md)
- [Testing Report](docs/TESTING_REPORT.md)
- [Security Notes](docs/SECURITY_NOTES.md)
- [User Guide](docs/USER_GUIDE.md)
