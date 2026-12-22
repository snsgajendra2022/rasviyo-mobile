# Rasviyo — One App. Endless Flavours.

Enterprise multi-tenant food delivery marketplace, dining reservation platform, and **Rasviyo AI Connect** universal restaurant integration engine.

## Highlights
- **Zero Menu Recreation**: Connects Khana Khajana native outlets, `@rasviyo/connect-sdk` sites, WooCommerce, Shopify, Authorized REST/GraphQL/OpenAPI, Official MCP (Swiggy MCP), JSON/CSV feeds, and Partner Portal fallbacks without forcing restaurant owners to rebuild existing menus.
- **Universal Connector Contract**: 23 connector types, 17 explicit capabilities, 23 clearly defined integration statuses, and connector version/lifecycle management.
- **Standard Discovery Manifest**: `GET /.well-known/rasviyo-connect.json` (`rasviyo-connect/1.0`) with reference adapters for Node.js/TypeScript, PHP/Laravel, Java/Spring Boot, Python/Django, and Generic REST OpenAPI.
- **Enterprise Order Orchestration**: Server-authoritative minor-unit calculations, live quote verification, `Idempotency-Key` duplicate prevention, 20-state validated order lifecycle, transactional outbox, POS & Kitchen TV routing, and automatic failure refunds.
- **Super Admin Portal**: 46 API-backed integration views including the 9-Step Restaurant Onboarding Wizard, 17-Capability Matrix, Import Review Queue, Live Sync & Outbox Monitor, Order Routing & Manual Review Queue, Serviceability Zones, and AI Usage/Alert Monitoring.

## Project Structure
- `backend/` — Express + TypeScript REST API (`/api/v1`, `/.well-known/rasviyo-connect.json`, `/api/openapi.json`), MySQL migrations `002–005`, automated test suites, and 120-website load test.
- `frontend/` — Web Portal (`http://localhost:3000`) for Customer Discovery, Dine-in, Orders, Khana Khajana Partner POS/KDS + Rasviyo Marketplace settings, and Super Admin Rasviyo Connect console.
- `app/` — React Native / Expo mobile app (iOS & Android).
- `packages/rasviyo-connect-sdk/` — Universal SDK & multi-language reference implementations.
- `packages/design-tokens`, `packages/domain-types`, `packages/localization` — Shared workspace packages.

## Quick Start
```bash
# 1. Start Backend API (http://localhost:4000)
npm run dev:backend

# 2. Start Web Frontend (http://localhost:3000)
npm run dev:frontend

# 3. Start Mobile App (Expo iOS & Android)
EXPO_PUBLIC_API_URL=http://<YOUR_LAN_IP>:4000 npm run dev:app
```

## Verification
```bash
npm test
npm --workspace backend run typecheck
npm --workspace frontend run typecheck
npm --workspace packages/rasviyo-connect-sdk run typecheck
npm --workspace backend run load-test:connect
```

## Documentation
- [ARCHITECTURE.md](./ARCHITECTURE.md) — System & database architecture
- [INTEGRATION_GUIDE.md](./INTEGRATION_GUIDE.md) — SDK, Khana Khajana, and external onboarding guide
- [SECURITY.md](./SECURITY.md) — MFA, AES-256-GCM vault, SSRF, HMAC & AI prompt-injection defenses
- [TEST_REPORT.md](./TEST_REPORT.md) — Automated test & load benchmark results
- [DEPLOYMENT_GUIDE.md](./DEPLOYMENT_GUIDE.md) — Migrations, deployment & troubleshooting
- [PROJECT_TRACKER.md](./PROJECT_TRACKER.md) & [MASTER_IMPLEMENTATION_PLAN.md](./MASTER_IMPLEMENTATION_PLAN.md) — Completion status
