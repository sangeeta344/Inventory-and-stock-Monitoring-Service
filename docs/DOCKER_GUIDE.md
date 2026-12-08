# Docker & Docker Compose Guide

## Container Architecture
- `backend/Dockerfile`: Multi-stage `node:22-alpine` non-root container running `npx prisma db push && node src/server.js`.
- `store-website/Dockerfile`: Multi-stage Vite build served by `nginx:1.27-alpine` with SPA fallback (`docker/nginx.conf`).
- `owner-website/Dockerfile`: Multi-stage Vite build served by `nginx:1.27-alpine`.
- `docker-compose.yml`: Orchestrates `mysql` (8.0 + `mysql_data` volume), `backend`, `store-website`, `owner-website`, `prometheus`, and `grafana`.
- `docker-compose.legacy.yml`: Preserved legacy Flask container definition.

## Running with Docker Compose
1. Create a root `.env` from `.env.example` with secure passwords, `JWT_SECRET`, and `GEMINI_API_KEY`.
2. Build and start the full stack:
   ```bash
   docker compose up -d --build
   ```
3. Seed initial demo data (first run only):
   ```bash
   docker compose exec backend npm run prisma:seed
   ```
4. Access the services:
   - Website 1 (Store Management): `http://localhost:5173`
   - Website 2 (Owner Dashboard): `http://localhost:5174`
   - Backend API Health: `http://localhost:5000/api/health`
   - Prometheus: `http://localhost:9090`
   - Grafana: `http://localhost:3001`

## Useful Commands
- View logs: `docker compose logs -f backend`
- Stop services: `docker compose down` (preserves `mysql_data` and `backend_uploads`)
