# Installation Guide

## Prerequisites
- Node.js 22+ (tested on v24.18.0)
- MySQL 8.0 (local service or Docker container)

## Step 1: Configure Environment Variables
1. Copy `backend/.env.example` to `backend/.env` and set:
   - `DATABASE_URL="mysql://root:YOUR_URL_ENCODED_PASSWORD@localhost:3306/smart_supermarket"`
   - `JWT_SECRET` (random 32+ char string)
   - `GEMINI_API_KEY` (optional; deterministic fallback activates automatically if blank)
   - `GEMINI_MODEL=gemini-2.5-flash`
2. Copy `store-website/.env.example` to `store-website/.env`.
3. Copy `owner-website/.env.example` to `owner-website/.env`.

## Step 2: Install Dependencies & Initialize MySQL
```powershell
cd backend
npm install
npx prisma generate
npx prisma db push
npm run prisma:seed

cd ..\store-website
npm install

cd ..\owner-website
npm install
```

## Step 3: Start All Three Services
- **Terminal 1 (Backend on port `5000`):** `cd backend && npm run dev`
- **Terminal 2 (Store Website on port `5173`):** `cd store-website && npm run dev`
- **Terminal 3 (Owner Website on port `5174`):** `cd owner-website && npm run dev`

## Seeded Test Accounts (Default Password: `Supermarket@123`)
- `owner` (`OWNER`) — Full access to Website 1 and Website 2
- `admin1` (`ADMIN`) — Store Admin (Website 1)
- `manager1` (`STORE_MANAGER`) — Store Manager (Website 1)
- `cashier1`, `cashier2` (`CASHIER`) — POS & Returns (Website 1)
