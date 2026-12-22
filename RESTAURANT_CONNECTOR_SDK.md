# RESTAURANT_CONNECTOR_SDK.md — Rasviyo Connect Native Restaurant SDK Guide

Package: `@rasviyo/connect-sdk` (`packages/rasviyo-connect-sdk/`)

## 1. Overview
The Rasviyo Connect SDK lets any restaurant website (single-tenant independent restaurant or multi-tenant SaaS hub like Khana Khajana) pair securely with Rasviyo, publish its existing menu without manual re-entry, receive idempotent orders into POS/KDS, and push signed real-time status & payment callbacks back to Rasviyo.

## 2. Discovery Manifest (`/.well-known/rasviyo-connect.json`)
Mounted automatically by `createRasviyoConnectHandler()` (non-sensitive metadata only; zero secrets):
- `protocol`: `"rasviyo-connect"`
- `protocolVersion`: `"1.1.0"`
- `mode`: `"SINGLE_TENANT"` | `"MULTI_TENANT_HUB"`
- `authMethods`: `["HMAC_SIGNED", "BEARER_TOKEN"]`
- `capabilities`: `catalogSync`, `quoteApi`, `orderPush`, `orderCancel`, `webhooks`, `posForwarding`, `kitchenTvForwarding`, etc.
- `endpoints`: `health`, `authorize`, `credentialRotate`, `credentialRevoke`, `catalog`, `quote`, `orders`, `orderStatus`, `orderCancel`.

## 3. Universal Adapter Methods (`ConnectProviderAdapter`)
| Method | Required | HTTP Route Exposed | Purpose |
|---|---|---|---|
| `getCatalog({ tenantId, since })` | Yes | `GET /api/rasviyo-connect/catalog` | Returns normalized restaurant profile, categories, items, variants, add-ons, prices (minor units), and stock flags. |
| `getQuote(req)` | Yes | `POST /api/rasviyo-connect/quote` | Live authoritative quote & stock verification before checkout. |
| `createOrder(req)` | Yes | `POST /api/rasviyo-connect/orders` | Idempotent order creation (enforces `idempotencyKey` to prevent duplicate orders, KOTs, and stock double-deduction). |
| `findOrderByIdempotencyKey(key)` | Recommended | `GET /api/rasviyo-connect/orders?idempotencyKey=...` | Enables Rasviyo ambiguous-timeout reconciliation without creating duplicates. |
| `getOrderStatus(externalOrderId)` | Yes | `GET /api/rasviyo-connect/orders/:externalOrderId` | Live fulfillment & delivery status lookup for reconciliation. |
| `updateOrder(externalOrderId, patch)` | Optional | `PATCH /api/rasviyo-connect/orders/:externalOrderId` | Accepts order modifications or status overrides. |
| `cancelOrder(externalOrderId, reason)` | Yes | `POST /api/rasviyo-connect/orders/:externalOrderId/cancel` | Cancels order and triggers POS/KDS/inventory reversal. |
| `synchronizePayment(externalOrderId, payment)` | Optional | `POST /api/rasviyo-connect/orders/:externalOrderId/payment` | Synchronizes payment capture or refund state separately from fulfillment status. |

## 4. Sending Signed Order Status Webhooks Back to Rasviyo
```ts
import { signOrderStatusWebhookEvent } from '@rasviyo/connect-sdk';

const signed = signOrderStatusWebhookEvent(process.env.RASVIYO_WEBHOOK_SECRET!, {
  eventId: `evt_${crypto.randomUUID()}`,
  websiteId: process.env.RASVIYO_WEBSITE_ID!,
  tenantId: process.env.RASVIYO_TENANT_ID!,
  rasviyoOrderId,
  externalOrderId,
  status: 'PREPARING',
  prepTimeMinutes: 18,
  version: 3,
});

await fetch('https://api.rasviyo.com/api/v1/connect/webhooks/order-status', {
  method: 'POST',
  headers: signed.headers,
  body: signed.rawBody,
});
```

## 5. Multi-Tenant Khana Khajana Reusable Connector
Khana Khajana portals reuse `backend/src/routes/khanaKhajanaConnect.ts` (`/.well-known/rasviyo-connect.json` + `/api/rasviyo-connect/*`) across all branches with per-branch marketplace settings (`GET/PUT /api/v1/partner/marketplace/settings`) and optional marketplace price overrides without mutating POS prices.
