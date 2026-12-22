# DEPLOYMENT_GUIDE.md — Setup, Migrations, Deployment & Troubleshooting

## 1. Prerequisites
- Node.js `>= 20.x`
- MySQL `8.0+` (optional for local dev; automatically falls back to in-memory store if unavailable)
- Expo CLI (for iOS / Android React Native builds in `app/`)

## 2. Environment Configuration
1. Copy `.env.example` (or `backend/.env.example`) to `backend/.env`.
2. Set strong production secrets before deploying:
   - `RASVIYO_MASTER_ENCRYPTION_KEY`: 64-hex-character (256-bit) key managed via KMS / Secrets Manager.
   - `PLATFORM_SECRET_KEY`: 32+ byte random secret.
   - `SUPER_ADMIN_PASSWORD` & `SUPER_ADMIN_TOTP_SECRET` (Base32).
   - `PAYMENT_WEBHOOK_SECRET`: payment gateway webhook signing secret.
   - `AI_API_URL`, `AI_API_KEY`, `AI_MODEL` (optional; deterministic fallback runs cleanly when unset).

## 3. Database Migrations (Safe & Reversible)
MySQL automatically applies `schema.sql` and migrations `002` → `005` on backend boot (`backend/src/db/mysql.ts`). For manual production deployment:
```bash
mysql -u "$MYSQL_USER" -p "$MYSQL_DATABASE" < backend/sql/schema.sql
mysql -u "$MYSQL_USER" -p "$MYSQL_DATABASE" < backend/sql/migrations/002_universal_platform_integrations.sql
mysql -u "$MYSQL_USER" -p "$MYSQL_DATABASE" < backend/sql/migrations/003_rasviyo_connect.sql
mysql -u "$MYSQL_USER" -p "$MYSQL_DATABASE" < backend/sql/migrations/004_connect_credentials.sql
mysql -u "$MYSQL_USER" -p "$MYSQL_DATABASE" < backend/sql/migrations/005_rasviyo_ai_connect_enterprise.sql
```
Rollback scripts exist for every migration (`*.down.sql`).

## 4. Running Services
```bash
# Install dependencies
npm install

# Start Backend API (port 4000, exposes /.well-known/rasviyo-connect.json & /api/v1/*)
npm run dev:backend

# Start Web Portal (port 3000, proxies /.well-known/rasviyo-connect.json & /api/rasviyo-connect/*)
npm run dev:frontend

# Start React Native Expo App
EXPO_PUBLIC_API_URL=http://<YOUR_LAN_IP>:4000 npm run dev:app
```

## 5. Production Scaling Notes
- **Stateless API Replicas**: Run multiple Node.js API replicas behind an HTTPS reverse proxy (Nginx / ALB / Cloudflare).
- **Sync Workers & Outbox**: For >1,000 connected websites, run dedicated background worker replicas executing scheduled sync jobs and outbox dispatch using distributed locks (`sync_checkpoints.lock_owner` / Redis).
- **TLS & Headers**: Terminate TLS 1.3 at the ingress gateway and preserve `X-Forwarded-Proto` and `X-Forwarded-Host` so `/.well-known/rasviyo-connect.json` advertises the canonical HTTPS origin.

## 6. Troubleshooting Guide
- **`404` on `/.well-known/rasviyo-connect.json` for an external restaurant**: Expected for sites that haven't installed `@rasviyo/connect-sdk`. Use WooCommerce, Shopify, Authorized REST/GraphQL, CSV/JSON feed, or Partner Portal fallback instead.
- **`422 SSRF_BLOCKED`**: Target URL resolved to a private/loopback/metadata IP or non-HTTPS endpoint in production. Use a public HTTPS API domain.
- **`409 STALE_PRICE` or `409 ITEM_UNAVAILABLE`**: Live quote detected a price or stock change at the restaurant. Rasviyo automatically refreshed its catalog; prompt customer to confirm the updated cart total.
- **`401 INVALID_SIGNATURE` on webhooks**: Verify server clocks are NTP-synced (replay window is ±300s) and signing uses the exact raw JSON body (`${timestamp}.${rawBody}`).
- **Known Limitations**: Real production connections to third-party marketplaces (Swiggy Production MCP, Zomato Partner API, ONDC production registry, third-party POS systems) require merchant-approved commercial credentials and OAuth allowlisting. Controlled sandbox adapters are explicitly labeled `Sandbox / Demo`.
