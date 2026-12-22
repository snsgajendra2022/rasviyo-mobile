# ORDER_SYNC_DEPLOYMENT.md — Production Deployment & Operations Guide

## 1. Required Environment Variables
| Variable | Required in Production | Purpose |
|---|---|---|
| `RASVIYO_MASTER_ENCRYPTION_KEY` | **Yes** (32+ bytes) | AES-256-GCM master key for encrypting connector API & webhook secrets. |
| `SUPER_ADMIN_TOTP_SECRET` | **Yes** (Base32) | RFC 6238 TOTP second factor for Super Admin sessions. |
| `MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_USER`, `MYSQL_PASSWORD`, `MYSQL_DATABASE` | **Yes** | Primary MySQL 8 database backing migrations `002–007`. |
| `RASVIYO_ALLOW_PRIVATE_INTEGRATIONS` | Optional (`false` default) | Keep unset/`false` in production so SSRF blocks all private/loopback endpoints. |
| `PORT` | Optional (`4000` default) | Backend API listening port. |

## 2. Database Migration (`007_universal_order_sync.sql`)
- Executed automatically on backend boot by `backend/src/db/mysql.ts` whenever `MYSQL_HOST` is configured.
- Creates 7 tables: `connector_order_sync_settings`, `order_external_mappings`, `order_sync_outbox`, `order_sync_attempts`, `order_status_history`, `order_webhook_events`, `order_sync_dead_letter`.
- Rollback script: `backend/sql/migrations/007_universal_order_sync.down.sql`.

## 3. Background Worker & Real-Time SSE
- `backend/src/server.ts` starts `orderSyncStore.startWorker(5_000)` to process due transactional outbox retries every 5 seconds with exponential backoff + jitter and circuit-breaker recovery (`OPEN -> HALF_OPEN -> CLOSED`).
- Reverse proxies (Nginx / ALB / Cloudflare) serving `/api/v1/orders/:id/stream` and `/api/v1/admin/connect/order-sync/stream` MUST disable response buffering (`proxy_buffering off;`, `X-Accel-Buffering: no`) and allow long-lived HTTP connections (backend emits `: keepalive` every 20s).

## 4. Onboarding a Connected Restaurant Website for Two-Way Order Sync
1. Restaurant installs `@rasviyo/connect-sdk` (exposing `/.well-known/rasviyo-connect.json` and `/api/rasviyo-connect/*`) or provides authorized REST/WooCommerce/Shopify order credentials.
2. Super Admin connects the website via **Platform Integrations → AI Connect** and verifies credentials in **Authorization Vault**.
3. Open **Platform Integrations → Order Sync**:
   - Confirm capability badge reads **Order API Ready** (not `Menu / Read-Only`).
   - Click **Test** to verify live health & latency.
   - Configure **Retry Policy** & **Webhook Callback URL** if custom tuning is needed.
   - Place a sandbox/test order and click **Timeline** to verify end-to-end outbound acknowledgement + inbound HMAC webhook status updates.

## 5. Pre-Deployment Verification Checklist
```bash
npm test
npm --workspace backend run typecheck
npm --workspace frontend run typecheck
npm --workspace packages/rasviyo-connect-sdk run typecheck
npm --workspace backend run load-test:connect
```
