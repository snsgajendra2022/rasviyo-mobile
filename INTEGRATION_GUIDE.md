# INTEGRATION_GUIDE.md — Connecting Restaurants to Rasviyo AI Connect

## 1. Native Khana Khajana Restaurants (Zero Configuration)
1. **Shared Multi-Tenant Backend**: Already mounted on `backend/src/routes/khanaKhajanaConnect.ts`, exposing `GET /.well-known/rasviyo-connect.json` and `/api/rasviyo-connect/*`.
2. **Partner Controls**: Restaurant owners open **POS & Partner → Rasviyo Marketplace** to toggle branch publishing, categories/items, images, prices, stock, POS/Kitchen TV forwarding, delivery availability, and optional marketplace-specific price overrides (without modifying POS menu prices).
3. **One-Time Pairing**: Super Admin clicks **Generate Khana Khajana Pairing Code** (`POST /api/v1/admin/connect/khana-khajana/pairing-code`) or uses **9-Step Onboarding** to establish AES-256-GCM 256-bit credentials automatically.

## 2. Independent Restaurant Websites (Universal SDK Reference Adapters)
Mount `GET /.well-known/rasviyo-connect.json` (non-sensitive metadata only) and `/api/rasviyo-connect/*` using the matching reference adapter:

| Stack | Reference Implementation |
|---|---|
| Node.js / Express / Next.js / NestJS | `packages/rasviyo-connect-sdk/src/index.ts` |
| PHP / Laravel | `packages/rasviyo-connect-sdk/adapters/laravel/RasviyoConnectController.php` |
| Java / Spring Boot | `packages/rasviyo-connect-sdk/adapters/spring-boot/RasviyoConnectController.java` |
| Python / Django | `packages/rasviyo-connect-sdk/adapters/django/rasviyo_connect_views.py` |
| Generic REST / Flask / Go / .NET | `packages/rasviyo-connect-sdk/adapters/rest-api/rasviyo-connect-openapi.yaml` |

### Required Discovery Manifest (`GET /.well-known/rasviyo-connect.json`)
- Must be public JSON returning **non-sensitive metadata only** (`protocol: "rasviyo-connect/1.0"`, `platformType`, `mode`, `merchantName`, `websiteUrl`, `authMethods`, `capabilities`, `endpoints`, `webhookEvents`).
- Never include API keys, secrets, tokens, or internal credentials in the manifest.

## 3. Websites Without Rasviyo SDK (No Problem!)
Rasviyo AI Connect treats missing SDK as an informational state (`SDK_NOT_DETECTED`), never as a broken website:
- **WooCommerce**: Supply authorized `Consumer Key` + `Consumer Secret` (`WOOCOMMERCE` mode).
- **Shopify**: Supply authorized Admin/Storefront access token (`SHOPIFY` mode).
- **Official Marketplace MCP (e.g. Swiggy MCP)**: Complete OAuth 2.1 + PKCE flow (`OFFICIAL_MCP` mode).
- **Authorized REST / GraphQL / OpenAPI**: Upload authorized API docs into AI Integration Assistant to generate reviewable field mappings and adapter scaffolds.
- **CSV / JSON Feeds**: Configure authorized catalog feed URL (`CSV_FEED` / `JSON_FEED`) for browse-only catalog sync.
- **Restaurants Without Websites or APIs**: Onboard via `MANUAL_PARTNER_PORTAL` fallback so orders are fulfilled directly in the Rasviyo Partner Portal.

## 4. Webhook Signing Contract
Every inbound webhook to `POST /api/v1/connect/webhooks/:websiteId` must include:
- `X-Rasviyo-Timestamp`: Unix epoch seconds (must be within ±300 seconds)
- `X-Rasviyo-Signature`: Lowercase hex `HMAC-SHA256(webhookSecret, "${timestamp}.${rawBody}")`
