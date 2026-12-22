# ORDER_SYNC_TEST_CASES.md — Automated Verification Matrix

Automated suite: `backend/test/rasviyo-order-sync.test.ts` (included in `npm test`).
All remote tests execute against isolated local Express sandbox servers (`isSandbox: true`) — zero production orders are placed.

| # | Requirement / Scenario | Test Group in `rasviyo-order-sync.test.ts` | Verified Result |
|---|---|---|---|
| 1 | Order placement from mobile application (`RASVIYO_MOBILE`) | Group 1–6 | PASS |
| 2 | Order placement from web portal (`RASVIYO_WEB`) | Group 1–6 | PASS |
| 3 | Successful remote restaurant order creation via Native SDK | Group 1–6 | PASS |
| 4 | Correct restaurant & tenant routing (zero cross-routing) | Group 1–6 | PASS |
| 5 | Multiple dynamically connected websites (no hardcoded URLs) | Group 1–6 | PASS |
| 6 | Product, variant & add-on mapping (`externalProductId`) | Group 1–6 | PASS |
| 7 | Price changes during checkout detected by live quote | Group 7–8 | PASS |
| 8 | Out-of-stock item rejection | Group 7–8 | PASS |
| 9 | Duplicate order, duplicate KOT & double stock deduction prevention | Group 9 | PASS |
| 10 | Invalid credentials handling (HTTP 401) | Group 10–12 | PASS |
| 11 | Expired credentials handling (never falsely marks `ACCEPTED`) | Group 10–12 | PASS |
| 12 | Remote website downtime preserves order in outbox | Group 10–12 | PASS |
| 13 | Ambiguous API timeout after remote creation reconciles via `GET /orders?idempotencyKey=...` without duplicate `POST /orders` or stock double-deduction | Group 13–14 | PASS |
| 14 | Automatic backoff scheduling & manual retry recovery | Group 10–12 & 13–14 | PASS |
| 15 | Webhook HMAC-SHA256 signature & 300s replay timestamp validation | Group 15–23 | PASS |
| 16 | Duplicate webhook `eventId` deduplication (`DUPLICATE_IGNORED`) | Group 15–23 | PASS |
| 17 | Out-of-order / regressive status event rejection (`DELIVERED -> ACCEPTED`) | Group 15–23 | PASS |
| 18 | Infinite synchronization loop guard (origin + version) | Group 15–23 | PASS |
| 19 | Restaurant acceptance & rejection + auto-refund | Group 15–23 & `blueprint.test.ts` | PASS |
| 20 | Full kitchen lifecycle sync (`ACCEPTED -> PREPARING -> READY -> OUT_FOR_DELIVERY -> DELIVERED`) | Group 15–23 | PASS |
| 21 | Independent payment status synchronization (`synchronizePayment`) | Group 15–23 | PASS |
| 22 | Cancellation synchronization (`cancelOrder` + `reconcileOrders`) | Group 24–25 | PASS |
| 23 | Refund reconciliation separate from fulfillment status | Group 15–23 | PASS |
| 24 | Cross-tenant webhook denial (`403`), SSRF block on non-sandbox private IPs & raw card scrubbing | Group 15–23 & 24–25 | PASS |
| 25 | Inventory deduction consistency, single-restaurant cart policy (`409`), Partner POS source filter, Admin Overview/Timeline & Customer SSE stream | Group 1–6, 7–8, 24–25 | PASS |

## Latest Full Verification Output
- `npm test`: **59 / 59 tests PASS** across **8 suites** (`0 fail`)
- `npm --workspace backend run typecheck`: **0 errors**
- `npm --workspace frontend run typecheck`: **0 errors**
- `npm --workspace packages/rasviyo-connect-sdk run typecheck`: **0 errors**
- `npm --workspace backend run load-test:connect`: **120 / 120 concurrent orders succeeded (1,025 orders/sec, 0 failed)**
