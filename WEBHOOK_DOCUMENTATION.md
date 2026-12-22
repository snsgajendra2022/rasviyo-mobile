# WEBHOOK_DOCUMENTATION.md — Bidirectional Order & Payment Webhooks

## 1. Endpoint
`POST /api/v1/connect/webhooks/order-status`

## 2. Authentication & Replay Protection (HMAC-SHA256)
Every inbound webhook MUST include:
- `Content-Type: application/json`
- `X-Rasviyo-Timestamp`: Unix epoch seconds (string). Rejected with `401` if skew exceeds **300 seconds**.
- `X-Rasviyo-Signature`: Hex HMAC-SHA256 of `${timestamp}.${rawBody}` using the website's AES-256-GCM decrypted `webhookSecretEnc` (optional `sha256=` prefix accepted; compared with `crypto.timingSafeEqual`).
- `X-Rasviyo-Event-Id` (or `eventId` in JSON body): Unique immutable event identifier for deduplication.
- `X-Rasviyo-Website-Id` (or `websiteId` in query/body) and optional `X-Rasviyo-Tenant-Id` (or `tenantId` in body) for strict tenant isolation (`403` on mismatch).

## 3. Payload Schema
```json
{
  "eventId": "evt_k_20261222_001",
  "eventType": "order.status.updated",
  "websiteId": "rcw_sync_a",
  "tenantId": "tenant_sync_a",
  "rasviyoOrderId": "ord_1234",
  "externalOrderId": "SANDBOX_A-ORD-1",
  "status": "PREPARING",
  "paymentStatus": "CAPTURED",
  "refundStatus": "NONE",
  "prepTimeMinutes": 18,
  "reason": null,
  "eventVersion": 3
}
```
Both `eventVersion` and `version` are accepted for monotonic ordering.

## 4. Idempotency, Ordering & Loop Prevention
1. **Duplicate Event Detection:** Previously processed `eventId` values are recorded in `order_webhook_events` (`DUPLICATE_IGNORED`) and return `200 OK` with `{ accepted: true, reason: "DUPLICATE_IGNORED" }`.
2. **Out-of-Order / Stale Protection:** Events with `eventVersion <= mapping.lastEventVersion` or invalid regressive transitions (e.g., `DELIVERED -> ACCEPTED`) are safely ignored (`OUT_OF_ORDER_IGNORED`) without corrupting local order state.
3. **Loop Prevention:** Every transition records `origin` (`RASVIYO_SYSTEM`, `PARTNER_POS`, `RESTAURANT_REMOTE`, `ADMIN_OVERRIDE`) and `eventVersion`. Duplicate status updates from the same origin or stale version are short-circuited.
4. **Separate Payment & Fulfillment Lifecycles:** A refund webhook (`paymentStatus: "REFUNDED"`, `refundStatus: "REFUNDED"`) updates payment/refund state cleanly without regressing fulfillment status.

## 5. Real-Time Propagation
Accepted updates immediately emit on `orderSyncStore.events`, pushing live Server-Sent Events (`event: order_update`) to:
- Customer Mobile & Web tracking (`GET /api/v1/orders/:id/stream`)
- Super Admin Order Sync telemetry (`GET /api/v1/admin/connect/order-sync/stream`)
- Partner POS/KDS order views (`GET /api/v1/partner/orders`)
