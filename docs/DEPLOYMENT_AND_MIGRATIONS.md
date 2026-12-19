# Khana Khajana — Deployment, Migrations & Rollback Guide

## 1. Environment Variables (`backend/.env`)
Required for production:
- `PORT=4000`
- `NODE_ENV=production` (automatically disables the `x-demo-user-id` dev fallback header)
- `MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_USER`, `MYSQL_PASSWORD`, `MYSQL_DATABASE=khana_khajana`
- `PLATFORM_SECRET_KEY` (32+ random bytes used for AES-256-GCM credential vault encryption — store in KMS / Secret Manager)
- `PAYMENT_WEBHOOK_SECRET` (HMAC secret for payment webhooks)
- `SUPER_ADMIN_PASSWORD` & `SUPER_ADMIN_TOTP_SECRET` (rotate before production launch)

## 2. Database Migrations & Rollback
- Base schema: `backend/sql/schema.sql`
- Universal Platform Integrations Migration 002 (47 tables + snapshot table): `backend/sql/migrations/002_universal_platform_integrations.sql`
- Automatically applied idempotently (`CREATE TABLE IF NOT EXISTS`) on backend startup via `initMysqlAndHydrate()`.
- To roll back Migration 002 without touching original blueprint tables:
  ```bash
  mysql -h 127.0.0.1 -u root khana_khajana < backend/sql/migrations/002_universal_platform_integrations.down.sql
  ```

## 3. Running Locally
```bash
# Terminal 1 — Backend API + Swagger Docs (http://localhost:4000/api/docs)
npm run dev:backend

# Terminal 2 — Web Portal & Super Admin Console (http://localhost:3000)
npm run dev:frontend

# Terminal 3 — Expo Mobile App
npm run dev:app
```

## 4. Verification Commands
```bash
npm run typecheck
cd backend && NODE_ENV=test npm test
```
