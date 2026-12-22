# ARCHITECTURE.md — Rasviyo AI Connect System Architecture

## 1. High-Level Topology

```
Customer Web (localhost:3000) & React Native App (Expo)
                    │
                    ▼
        Rasviyo API Gateway (Express + TS, localhost:4000)
          ├── /.well-known/rasviyo-connect.json  (Native Khana Khajana Discovery)
          ├── /api/rasviyo-connect/*             (Native Multi-Tenant Hub Endpoints)
          ├── /api/v1/connect/*                  (Unified Catalog, Live Orders, Webhooks, Serviceability)
          ├── /api/v1/partner/marketplace/*      (Khana Khajana Rasviyo Marketplace Controls)
          ├── /api/v1/admin/connect/*            (Super Admin 9-Step Wizard, 23 Connectors, Sync, Outbox, Lifecycles)
          └── /api/openapi.json                  (OpenAPI 3.0.3 Documentation)
                    │
     ┌──────────────┼──────────────────────────────┐
     ▼              ▼                              ▼
MySQL (002-005)  Background Sync & Outbox    External Authorized Connectors
                 - Cursor Checkpoints         - Khana Khajana Native Hub
                 - Distributed Lock Lease     - @rasviyo/connect-sdk (Node/Laravel/Spring/Django)
                 - Exponential Backoff & DLQ  - WooCommerce v3 / Shopify Admin
                 - Transactional Outbox       - Swiggy Official MCP (OAuth 2.1 PKCE)
                 - Stale-Data Checkout Guard  - ONDC Beckn / REST / GraphQL / JSON / CSV
```

## 2. Core Subsystems

### 2.1 Universal Connector Contract (`backend/src/domain/connectorContract.ts`)
- **23 Connector Types:** `KHANA_KHAJANA_NATIVE`, `WOOCOMMERCE`, `SHOPIFY`, `WORDPRESS_CUSTOM`, `LARAVEL_CUSTOM`, `SPRING_BOOT`, `NODE_EXPRESS`, `NEXTJS`, `NESTJS`, `DJANGO`, `FLASK`, `REST_API`, `GRAPHQL_API`, `OPENAPI_SCHEMA`, `WEBHOOK_CONNECTOR`, `RASVIYO_SDK`, `AUTHORIZED_POS`, `AUTHORIZED_MARKETPLACE`, `CSV_EXCEL_IMPORT`, `JSON_IMPORT`, `AUTHORIZED_WEBSITE_CATALOG_IMPORT`, `AI_CUSTOM_ADAPTER`, `MANUAL_PARTNER_PORTAL`.
- **17 Explicit Capabilities:** `RESTAURANT_READ`, `BRANCH_READ`, `CATEGORY_READ`, `MENU_READ`, `IMAGE_READ`, `VARIANT_READ`, `ADDON_READ`, `PRICE_READ`, `INVENTORY_READ`, `AVAILABILITY_READ`, `LIVE_QUOTE`, `ORDER_CREATE`, `ORDER_READ`, `ORDER_CANCEL`, `ORDER_STATUS`, `REFUND_STATUS`, `WEBHOOK_RECEIVE`.
- **23 Standardized Integration Statuses:** Eliminates misleading missing-SDK errors for ordinary websites (`PLATFORM_IDENTIFIED`, `SDK_NOT_DETECTED`, `CATALOG_ONLY`, `FULL_ORDER_INTEGRATION`, `MANUAL_FULFILLMENT`, etc.).

### 2.2 Canonical Data Mapping & Source-of-Truth (`backend/src/domain/enterpriseConnectEngine.ts`)
- External restaurant systems remain source-of-truth for menu items, prices, stock, and variants; Rasviyo remains source-of-truth for customer carts, marketplace orders, promotions, and integration config.
- Khana Khajana partners can configure **explicit marketplace-specific price overrides** (`priceOverridesMinor`) without overwriting source POS prices.
- Composite entity identity `(connector_id, tenant_id, branch_id, entity_type, external_entity_id)` prevents duplicates across multi-branch chains and supports soft deletion of removed items.
- Incomplete/invalid records enter `import_review_queue` instead of being silently discarded.

### 2.3 Order Orchestration, 20-State Lifecycle & Transactional Outbox
- Live quote verification before payment capture prevents stale prices (`409 STALE_PRICE`) and out-of-stock orders (`409 ITEM_UNAVAILABLE`), refreshing the Rasviyo catalog immediately.
- `Idempotency-Key` prevents duplicate orders, duplicate payments, and duplicate POS/KDS tickets.
- All orders record `orderSource = 'RASVIYO'`, track forwarding attempts (`order_forwarding_attempts`), emit outbox events (`outbox_events`), and enforce validated 20-state transitions (`CREATED` → ... → `DELIVERED` / `REFUNDED`), rejecting duplicate and out-of-order regressions.

### 2.4 Database Schema (`backend/sql/migrations/`)
- `002_universal_platform_integrations.sql`: Geography hierarchy, platforms, credentials, unified catalog, offers, universal orders, settlements.
- `003_rasviyo_connect.sql`: `connect_websites`, `connect_order_idempotency`, `connect_sync_queue`, `connect_ai_sessions`.
- `004_connect_credentials.sql`: `connect_credentials` (256-bit AES-256-GCM credential lifecycle & rotation).
- `005_rasviyo_ai_connect_enterprise.sql`: `integration_connectors`, `connector_versions`, `integration_capabilities`, `external_entity_mappings`, `field_mappings`, `sync_checkpoints`, `import_review_queue`, `khana_khajana_marketplace_settings`, `khana_khajana_price_overrides`, `order_events`, `order_external_mappings`, `order_forwarding_attempts`, `outbox_events`, `restaurant_service_areas`, `ai_usage_metrics`, `system_notifications`.
