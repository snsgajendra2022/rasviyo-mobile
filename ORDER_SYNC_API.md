# ORDER_SYNC_API.md — Universal Two-Way Order Synchronization API Reference

All endpoints are served under `/api/v1` and documented in OpenAPI 3.0.3 at `GET /api/openapi.json` (Swagger UI: `GET /api/docs`).

## 1. Customer Ordering & Real-Time Tracking
| Method | Path | Auth | Description |
|---|---|---|---|
| `POST` | `/api/v1/orders` | Customer Bearer | Places an order with `Idempotency-Key` header and optional `orderSource` (`RASVIYO_MOBILE` \| `RASVIYO_WEB`). Atomically enqueues transactional outbox sync for order-enabled connected websites. |
| `GET` | `/api/v1/orders/:id/stream` | Customer Bearer (owner) | Server-Sent Events (`text/event-stream`) delivering initial order snapshot (`event: snapshot`) and real-time bidirectional updates (`event: order_update`) with 20s keepalive heartbeats. |

## 2. Restaurant Partner Portal (POS / KDS)
| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/api/v1/partner/orders` | Partner Roles | Lists scoped orders with `?outletId=ALL\|<id>` and `?source=ALL\|WEBSITE\|RASVIYO_MOBILE\|RASVIYO_WEB\|POS\|QR_MENU`. Returns `orderSource`, `syncStatus`, `externalOrderId`, `prepTimeMinutes`, `customerName`, `customerPhone`, `specialInstructions`, and `cancellationReason`. |
| `POST` | `/api/v1/partner/orders/:id/accept` | Partner Roles | Accepts order, updates ETA, creates delivery offer if needed, and pushes `ACCEPTED` via `applyNormalizedOrderUpdate`. |
| `POST` | `/api/v1/partner/orders/:id/reject` | Partner Roles | Rejects order, auto-refunds captured payment, posts ledger journal, and pushes `REJECTED` + `REFUNDED` status. |
| `POST` | `/api/v1/partner/orders/:id/start-preparation` | Partner Roles | Transitions order to `PREPARING` and broadcasts SSE update. |
| `POST` | `/api/v1/partner/orders/:id/ready` | Partner Roles | Transitions order to `READY_FOR_PICKUP` (`READY`) and broadcasts SSE update. |
| `POST` | `/api/v1/partner/orders/:id/dispatch` | Partner Roles | Transitions order to `PICKED_UP` (`OUT_FOR_DELIVERY`). |
| `POST` | `/api/v1/partner/orders/:id/deliver` | Partner Roles | Transitions order to `DELIVERED`. |

## 3. Inbound Bidirectional Webhook
| Method | Path | Auth | Description |
|---|---|---|---|
| `POST` | `/api/v1/connect/webhooks/order-status` | HMAC-SHA256 Signature | Receives signed restaurant order/payment/refund status updates. Validates `X-Rasviyo-Timestamp` (<= 300s skew), `X-Rasviyo-Signature`, tenant isolation (`403` on mismatch), `eventId` deduplication, and transition/version ordering. |

## 4. Super Admin Platform Integrations — Order Sync Control Center
| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/api/v1/admin/connect/order-sync/overview` | `SUPER_ADMIN` / `OPS_ADMIN` | Returns live KPIs (`totalOrdersSynchronized`, `successfulCount`, `pendingCount`, `failedCount`, `acknowledgedCount`, `avgSyncLatencyMs`, `lastSuccessfulSyncAt`, `deadLetterCount`), per-website controls, recent orders, recent events, failed jobs, and DLQ items. |
| `GET` | `/api/v1/admin/connect/order-sync/orders/:orderId/timeline` | `SUPER_ADMIN` / `OPS_ADMIN` | Full per-order timeline: `mapping`, `outboxJob`, `history` (status transitions), and `attempts` (outbound dispatch & reconciliation calls). |
| `GET` | `/api/v1/admin/connect/order-sync/stream` | `SUPER_ADMIN` / `OPS_ADMIN` | Live SSE stream of synchronization events across all connected websites. |
| `PUT` | `/api/v1/admin/connect/order-sync/websites/:websiteId/settings` | `SUPER_ADMIN` / `OPS_ADMIN` | Updates `orderSyncEnabled`, `bidirectionalStatusSync`, `webhookCallbackUrl`, `maxRetries`, `requestTimeoutMs`, and `baseBackoffMs`. |
| `POST` | `/api/v1/admin/connect/order-sync/websites/:websiteId/test` | `SUPER_ADMIN` / `OPS_ADMIN` | Runs live `healthCheck()` and `discoverCapabilities()` against the connected website. |
| `POST` | `/api/v1/admin/connect/order-sync/websites/:websiteId/reconcile` | `SUPER_ADMIN` / `OPS_ADMIN` | Reconciles active orders against the restaurant's remote API and closes any status drift. |
| `POST` | `/api/v1/admin/connect/order-sync/jobs/:jobId/retry` | `SUPER_ADMIN` / `OPS_ADMIN` | Manually retries a failed or dead-lettered outbox synchronization job. |

## 5. Standardized Outbound Order Payload (`schemaVersion: "2.0"`)
```json
{
  "schemaVersion": "2.0",
  "rasviyoOrderId": "ord_1234",
  "rasviyoPublicRef": "RSV-9821",
  "externalOrderId": null,
  "restaurantId": "rcw_abcd",
  "tenantId": "tenant_abcd",
  "connectionId": "rcw_abcd",
  "orderSource": "RASVIYO_MOBILE",
  "orderType": "DELIVERY",
  "customer": { "name": "Aarav Sharma", "phone": "+9198...", "deliveryAddress": "14 City Centre" },
  "items": [
    {
      "productId": "item_1",
      "externalProductId": "ext_dish_1",
      "name": "Royal Thali",
      "variantId": "Regular",
      "addons": [{ "id": "mod_1", "name": "Boondi Raita", "priceMinor": 4000 }],
      "quantity": 2,
      "unitPriceMinor": 32000
    }
  ],
  "pricing": {
    "subtotalMinor": 72000,
    "discountMinor": 0,
    "taxMinor": 3600,
    "packagingMinor": 1500,
    "deliveryMinor": 3000,
    "grandTotalMinor": 80100,
    "currency": "INR"
  },
  "payment": { "method": "UPI", "status": "CAPTURED", "reference": "ord_1234" },
  "specialInstructions": "Less spicy please",
  "orderTimestamp": "2026-12-22T10:30:00.000Z",
  "idempotencyKey": "rsv_ord_rcw_abcd_ord_1234",
  "correlationId": "cor_a1b2c3d4e5f6"
}
```
Sensitive payment fields (`cardNumber`, `cvv`, `cardPin`, `expiry`, `pan`, etc.) are recursively stripped by `sanitizePayloadForOutbound()` before any network call.
