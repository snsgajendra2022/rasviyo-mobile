# AGENTS.md — Rasviyo AI Connect Engineering Guidelines

## Product Context
- **Product:** Rasviyo (`One App. Endless Flavours.`)
- **Integration Engine:** Rasviyo AI Connect (Enterprise Universal Restaurant Integration, Marketplace Synchronization & Order Orchestration Engine)
- **Primary Business Rule:** Existing restaurant owners MUST NOT be required to manually recreate existing menus when an authorized compatible integration is available.

## Monorepo Layout
- `backend/` (`@rasviyo/api`): Express + TypeScript REST API (`/api/v1`), MySQL migrations (`backend/sql/migrations/002–005`), AES-256-GCM credential vault, Rasviyo Connect V4 + Enterprise engine, Khana Khajana native connector (`/.well-known/rasviyo-connect.json`), Swiggy MCP Builders Hub, OpenAPI 3.0.3 spec (`/api/openapi.json`).
- `frontend/` (`@rasviyo/frontend`): Web portal (`http://localhost:3000`) serving Customer Marketplace, Khana Khajana Partner POS/KDS + Rasviyo Marketplace settings, and 46 Super Admin Rasviyo Connect views.
- `app/`: React Native / Expo mobile application (`iOS` & `Android`).
- `packages/rasviyo-connect-sdk/`: Universal SDK (`Node.js/TS`, `PHP/Laravel`, `Java/Spring Boot`, `Python/Django`, `Generic REST OpenAPI`).
- `packages/design-tokens`, `packages/domain-types`, `packages/localization`: Shared workspace packages.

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
