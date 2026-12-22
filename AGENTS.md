# AGENTS.md — Rasviyo AI Connect Engineering Guidelines

## Product Context
- **Product:** Rasviyo (`One App. Endless Flavours.`)
- **Integration Engine:** Rasviyo AI Connect (Enterprise Universal Restaurant Integration, Marketplace Synchronization & Order Orchestration Engine)
- **Primary Business Rule:** Existing restaurant owners MUST NOT be required to manually recreate existing menus when an authorized compatible integration is available.

## Monorepo Layout
- `backend/` (`@rasviyo/api`): Express + TypeScript REST API (`/api/v1`), MySQL migrations (`backend/sql/migrations/002–007`), AES-256-GCM credential vault, Rasviyo Connect V4 + Enterprise + Universal Two-Way Order Synchronization engine (`backend/src/domain/orderSyncEngine.ts`), Khana Khajana native connector (`/.well-known/rasviyo-connect.json`), Swiggy MCP Builders Hub, OpenAPI 3.0.3 spec (`/api/openapi.json`).
- `frontend/` (`@rasviyo/frontend`): Web portal (`http://localhost:3000`) serving Customer Marketplace, Partner POS/KDS with Order Source filter + Rasviyo Marketplace settings, and Super Admin Rasviyo Connect views including the Universal Order Sync control center and per-order synchronization timeline.
- `app/`: React Native / Expo mobile application (`iOS` & `Android`) with `RASVIYO_MOBILE` order source tagging and Partner POS source filtering.
- `packages/rasviyo-connect-sdk/`: Universal SDK (`Node.js/TS`, `PHP/Laravel`, `Java/Spring Boot`, `Python/Django`, `Generic REST OpenAPI`) with idempotent order creation (`GET /orders?idempotencyKey=...`), order updates (`PATCH /orders/:externalOrderId`), payment sync (`POST /orders/:externalOrderId/payment`), and `signOrderStatusWebhookEvent`.
- `packages/design-tokens`, `packages/domain-types`, `packages/localization`: Shared workspace packages.

## Universal Two-Way Order Synchronization Rules
- **Zero Hardcoding:** Never hardcode restaurant URLs, restaurant IDs, API endpoints, credentials, or provider configs. All routing resolves dynamically via `connectStore.websites` and `orderSyncStore`.
- **Transactional Outbox & Timeout Reconciliation:** Every order for a connected website creates an atomic `order_external_mappings` + `order_sync_outbox` record. On ambiguous timeouts, always reconcile via `getOrder(idempotencyKey)` before attempting another `POST /orders` to prevent duplicate orders, duplicate KOTs, and double inventory deduction.
- **Bidirectional Safety:** Maintain payment & refund statuses separately from normalized fulfillment statuses (`PENDING`..`CANCELLED`). Verify HMAC-SHA256 webhook signatures with a 300s replay window, deduplicate `eventId`, reject regressive/out-of-order transitions, and block infinite sync loops via origin + `eventVersion`.
- **Honest Capability Classification:** Menu feeds, read-only connectors, and referral-only sites must never be marked order-enabled or shown as `ACCEPTED` without verified restaurant acknowledgement.

## Non-Negotiable Engineering Rules
1. **No Fake Access or Mock Production Claims:** Never fabricate third-party credentials, bypass WAF/CAPTCHA/MFA, or present sandbox/demo connectors as live production connectors. Controlled sandbox providers MUST be labeled `isSandbox: true` (`Sandbox / Demo`).
2. **Missing SDK Is Informational:** An external website without `/.well-known/rasviyo-connect.json` is NOT broken — classify accurately and offer authorized REST/GraphQL/WooCommerce/Shopify/Feed/Partner-Portal fallbacks.
3. **Zero Silent Data Loss:** Invalid or incomplete imported records MUST enter `import_review_queue` for admin resolution; never invent missing prices, descriptions, allergens, or dietary tags.
4. **Deterministic Money & Orders:** All pricing, tax, commission, settlement, payment verification, and 20-state order lifecycle transitions run deterministically on the backend in integer minor units. AI assists onboarding/mapping only and never authorizes production/financial actions.
5. **Security:** Encrypt all stored credentials with AES-256-GCM (`backend/src/domain/secrets.ts`), enforce SSRF guards on outbound URLs, verify HMAC-SHA256 webhooks with 300s replay window, enforce RBAC & tenant isolation, and sanitize untrusted external text against prompt injection before AI analysis.

## Verification Commands
```bash
npm test
npm --workspace backend run typecheck
npm --workspace frontend run typecheck
npm --workspace packages/rasviyo-connect-sdk run typecheck
npm --workspace backend run load-test:connect
```
