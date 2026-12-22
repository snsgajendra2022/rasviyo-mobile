# ORDER_SYNC_ARCHITECTURE.md — Rasviyo Connect Universal Two-Way Order Synchronization

## 1. Overview
Rasviyo Connect provides a dynamic, multi-tenant, bidirectional order synchronization architecture connecting the **Rasviyo Mobile App** (`app/`), **Customer Web Portal** (`frontend/`), **Super Admin Portal**, and any authorized connected restaurant website (`Native SDK`, `Shared Backend / Khana Khajana`, `REST API`, `GraphQL`, `WooCommerce`, `Shopify`, `Webhook`, or `AI Custom Connector`).

No restaurant URL, restaurant ID, endpoint, credential, or provider configuration is hardcoded. Every order is dynamically routed via `connectStore.websites` and `orderSyncStore`.

## 2. End-to-End Flow

```text
Customer (Mobile / Web)
   │ POST /api/v1/orders (Idempotency-Key, orderSource)
   ▼
Rasviyo API (backend/src/routes/customer.ts)
   ├─ 1. Validate quote, single-restaurant cart policy, payment state
   ├─ 2. Create local Order + atomic OrderExternalMapping + OrderSyncOutboxJob
   └─ 3. Trigger immediate async dispatch (with 5s durable background worker)
          │
          ▼
UniversalOrderConnector (backend/src/domain/orderSyncEngine.ts)
   ├─ SSRF Guard (HTTPS + blocks private/internal IPs for non-sandbox)
   ├─ Sensitive-field scrubbing (strips cardNumber, cvv, cardPin, etc.)
   ├─ Circuit Breaker check (CLOSED / OPEN / HALF_OPEN)
   ├─ Ambiguous-timeout guard: on retry (attempt > 1), calls GET /orders?idempotencyKey=...
   │    • If remote order exists → links externalOrderId (RECONCILED), skips POST /orders
   │    • Otherwise → sends POST /orders with Idempotency-Key + X-Correlation-Id
   └─ Persists OrderSyncAttempt, OrderStatusHistory, or schedules exponential backoff + jitter / DLQ
          │
          ▼
Connected Restaurant Website / Native SDK / POS / KDS
   ├─ Displays order with Order Source badge, Rasviyo ID & Restaurant ID
   ├─ Enforces idempotent single KOT & single inventory deduction
   └─ Emits HMAC-SHA256 signed webhook on every kitchen/payment/refund change
          │ POST /api/v1/connect/webhooks/order-status
          ▼
Inbound Webhook Processor (orderSyncEngine.ts)
   ├─ Verify HMAC-SHA256 signature & 300s timestamp replay window
   ├─ Enforce tenant isolation (403 on mismatch)
   ├─ Deduplicate eventId (DUPLICATE_IGNORED)
   ├─ Validate normalized transition & eventVersion (reject out-of-order / self-origin loops)
   ├─ Update fulfillmentStatus independently of paymentStatus & refundStatus
   └─ Broadcast SSE event to Customer (/orders/:id/stream) & Admin (/admin/connect/order-sync/stream)
```

## 3. Normalized State Model
- **Fulfillment Statuses:** `PENDING`, `SUBMITTED`, `CONFIRMED`, `ACCEPTED`, `REJECTED`, `PREPARING`, `READY`, `OUT_FOR_DELIVERY`, `DELIVERED`, `COMPLETED`, `CANCELLED`.
- **Payment Statuses (independent):** `PENDING`, `AUTHORIZED`, `CAPTURED`, `FAILED`, `PARTIALLY_REFUNDED`, `REFUNDED`.
- **Refund Statuses (independent):** `NONE`, `PENDING`, `PARTIAL`, `REFUNDED`, `FAILED`.
- **Sync Origins (loop guard):** `RASVIYO_SYSTEM`, `PARTNER_POS`, `RESTAURANT_REMOTE`, `ADMIN_OVERRIDE`.

## 4. Database Schema (Migration `007_universal_order_sync.sql`)
1. `connector_order_sync_settings` — per-website toggles (`order_sync_enabled`, `bidirectional_status_sync`), webhook URL, retry/timeout/backoff policy, and circuit breaker state.
2. `order_external_mappings` — unique 1:1 mapping (`uk_rasviyo_order`, `uk_website_external_order`, `uk_idempotency_key`) between local Rasviyo orders and external restaurant orders.
3. `order_sync_outbox` — transactional outbox with exponential backoff + jitter scheduling.
4. `order_sync_attempts` — immutable outbound dispatch & reconciliation attempt telemetry (HTTP status, latency, redacted error).
5. `order_status_history` — immutable audit trail of normalized transitions, origin, and event version.
6. `order_webhook_events` — inbound webhook ledger for replay protection and `eventId` deduplication.
7. `order_sync_dead_letter` — dead-letter queue for exhausted or fatal sync jobs with manual retry tracking.

## 5. Multi-Restaurant Cart Policy
Rasviyo currently enforces a deterministic **single-restaurant cart policy** (`409 CART_OUTLET_CONFLICT` when adding an item from a different restaurant without `replaceExisting: true`), guaranteeing every order maps atomically to exactly one restaurant and tenant.
