# Khana Khajana Universal Platform Integration — Developer Architecture

## 1. Preserved Existing Stack & Extensions
This implementation preserves the existing Khana Khajana stack (`backend/` Express + TypeScript + MySQL 8/9, `frontend/` Web Portal, `app/` Expo React Native mobile app, and `packages/` shared tokens/types/i18n) without breaking any prior blueprint modules.

## 2. Core Backend Modules (`backend/src/`)
- `domain/secrets.ts` — AES-256-GCM encryption at rest (`PLATFORM_SECRET_KEY`), masked credential previews, recursive secret redaction for logs/errors.
- `types/platform.ts` — Domain models for the 9-level geography tree (`Country → State → District → City → Locality → PIN → Delivery Zone → Restaurant → Branch`), platform integrations, credentials, capabilities, ordering models, universal restaurant master, universal food catalog, sync jobs, commissions, settlements, RBAC permissions, and audit logs.
- `domain/adapters.ts` — Plugin-based `PlatformAdapter` interface implementing all 22 standardized operations, explicit `AdapterCapabilityManifest`, controlled `422 UNSUPPORTED_CAPABILITY` responses (never fake success), 6 sandbox/demo adapters (`direct_khana_khajana`, `demo_external_ordering`, `demo_regional_marketplace`, `demo_restaurant_chain`, `demo_restaurant_pos`, `demo_referral_platform`) + `ondc_beckn_adapter` and `custom_rest_adapter`, plus commercial catalog entries marked `PENDING_AUTHORIZATION`.
- `domain/geo.ts` — GPS Haversine lookup, PIN code & hierarchy resolution, strict serviceability enforcement (country alone is never sufficient; requires active hierarchy + eligible enabled non-maintenance platform + open branch).
- `domain/syncEngine.ts` — Executes all 11 sync types, rate-limit tracking, circuit breaker (`CLOSED`/`OPEN`/`HALF_OPEN`), duplicate restaurant detection (multi-signal verified business ID + GPS + address + name; never auto-merges on name alone), auto-suggested category mapping preserving original source classification, and dead-letter error tracking.
- `domain/orderRouter.ts` — Multi-platform price comparison (complete fee breakdown + referral disclaimer), single highest-precedence commission rule resolution (`RESTAURANT > PLATFORM > CITY > STATE > COUNTRY`), Universal Order Routing across Models A–E, idempotency protection, honest delivery tracking (never fabricates GPS when source lacks GPS), and post-payment failure recovery with automatic refund logging.
- `routes/platformAdmin.ts` — Super Admin APIs with granular RBAC (`requirePermission`), SSRF-validated HTTPS endpoints, HMAC webhook verification, and CSV exports.
- `routes/marketplace.ts` — Unified customer discovery, autocomplete, typo-tolerant search, price comparison, authoritative quotes, universal order placement, and tracking.
- `routes/openapi.ts` — Live OpenAPI 3.0.3 spec (`/api/openapi.json`) and interactive Swagger UI (`/api/docs`).

## 3. Super Admin Web Portal (`frontend/public/integrations/`)
All 35 screens from Section 3 are implemented as modular files loaded into the **Platform Integrations** Super Admin navigation tab:
- `registry.js` — 35-screen registry, filterable sidebar, platform picker, and 8 standard status badges (`Connected`, `Disconnected`, `Synchronizing`, `Authentication Expired`, `Configuration Required`, `Rate Limited`, `Maintenance`, `Failed`).
- `screens-core.js` — Screens 1–10 (Dashboard, Connected, Available, Add/Edit Platform, Config, Auth, Encrypted Credentials, Endpoints, Webhooks).
- `screens-mapping.js` — Screens 11–20 (Field, Restaurant/Duplicate, Menu, Category/20 Masters, Location/Global Geo, Price, Inventory, Order Router, Payment, Delivery Tracking).
- `screens-ops.js` — Screens 21–35 (Logs, Failed Records, Retry Queue, Health & Circuit Breakers, Commissions, Settlements, API Usage + CSV, Analytics + CSV, 15-Permission Matrix, Audit History, Enable/Disable, Maintenance Mode, Testing Console, Error Dashboard, Platform Overview).

## 4. Scaling Toward 1,000+ Platforms (Target Architecture Notes)
Current local verification runs on a single Node 22 process backed by MySQL 9 with write-through persistence. To scale horizontally toward 1,000+ platforms and millions of catalog items:
1. Offload `syncEngine.ts` jobs from inline HTTP handlers to a dedicated Redis + BullMQ worker pool with per-platform concurrency and rate-limit queues.
2. Add read replicas and PostGIS/spatial indexes (or MySQL `POINT` + `SPATIAL INDEX`) on `restaurant_branches` and `localities`.
3. Add a dedicated search index (Meilisearch / OpenSearch) fed by catalog outbox events for typo-tolerant national search.
4. Load-test and document actual throughput on production-sized hardware before publishing capacity guarantees.
