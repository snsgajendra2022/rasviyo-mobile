# CLAUDE.md — Rasviyo Engineering Assistant Context

This repository implements **Rasviyo** (`One App. Endless Flavours.`) and **Rasviyo Connect** (Autonomous Universal Restaurant Integration & Two-Way Order Synchronization Engine).

## Authoritative Engineering Rules
Follow all rules in `AGENTS.md`:
1. Never hardcode restaurant URLs, IDs, credentials, or endpoints.
2. Never fabricate third-party credentials, bypass WAF/CAPTCHA/MFA, or present sandbox connectors as live production connectors (`isSandbox: true` required for sandbox/demo).
3. All monetary math runs deterministically on the backend in integer minor units.
4. Encrypt stored secrets with AES-256-GCM (`backend/src/domain/secrets.ts`), enforce SSRF guards on outbound URLs (blocking private/loopback hosts for non-sandbox websites), verify HMAC-SHA256 webhooks with a 300s replay window, enforce tenant isolation & RBAC, and scrub sensitive payment fields (`cardNumber`, `cvv`, `cardPin`, etc.) before outbound transmission.

## Key Modules for Universal Two-Way Order Sync
- **Engine:** `backend/src/domain/orderSyncEngine.ts` (14-method `UniversalOrderConnector`, `StandardizedOrderPayload` v2.0, transactional outbox, exponential backoff + jitter, per-website circuit breaker, ambiguous-timeout reconciliation, DLQ, HMAC webhook processor, SSE broadcaster).
- **Database Migration:** `backend/sql/migrations/007_universal_order_sync.sql` (+ `.down.sql`), auto-executed by `backend/src/db/mysql.ts`.
- **Routes:**
  - Customer checkout & live SSE stream: `backend/src/routes/customer.ts` (`POST /api/v1/orders`, `GET /api/v1/orders/:id/stream`)
  - Partner POS orders, source filter & bidirectional status sync: `backend/src/routes/partner.ts`
  - Admin Order Sync APIs & inbound webhook: `backend/src/routes/rasviyoConnect.ts`
  - OpenAPI 3.0.3 spec: `backend/src/routes/openapi.ts`
- **Native SDK:** `packages/rasviyo-connect-sdk/src/index.ts` (`createRasviyoConnectHandler`, `signOrderStatusWebhookEvent`, `/.well-known/rasviyo-connect.json`).
- **UI:**
  - Web Partner POS with Order Source filter: `frontend/public/app.js`
  - Mobile checkout (`RASVIYO_MOBILE`) & Partner POS source filter: `app/app/checkout.tsx`, `app/app/partner.tsx`
  - Super Admin Platform Integrations Order Sync tab & per-order timeline: `frontend/public/integrations/screens-connect.js`
- **Automated Tests:** `backend/test/rasviyo-order-sync.test.ts` (7 test groups covering all 25 scenarios).

## Verification
```bash
npm test
npm --workspace backend run typecheck
npm --workspace frontend run typecheck
npm --workspace packages/rasviyo-connect-sdk run typecheck
npm --workspace backend run load-test:connect
```
