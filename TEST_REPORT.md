# TEST_REPORT.md — Rasviyo AI Connect Automated Verification & Load Test Report

Date: 2026-12-22
Command: `npm test && npm --workspace backend run typecheck && npm --workspace frontend run typecheck && npm --workspace packages/rasviyo-connect-sdk run typecheck && npm --workspace backend run load-test:connect`

## 1. Automated Test Suite Summary

| Test Suite | File | Tests | Result |
|---|---|---|---|
| Rasviyo Blueprint v1.1 Core API | `backend/test/blueprint.test.ts` | 3 | PASS |
| Super Admin Password + RFC 6238 TOTP MFA | `backend/test/blueprint.test.ts` | 8 | PASS |
| Universal Food Marketplace & Platform Integrations | `backend/test/platform-integrations.test.ts` | 7 | PASS |
| Rasviyo AI Connect Enterprise Verification | `backend/test/rasviyo-ai-connect-enterprise.test.ts` | 6 | PASS |
| Rasviyo AI Connect Autonomous Universal Engine (15 Mandatory Scenarios) | `backend/test/rasviyo-autonomous-connect.test.ts` | 15 | PASS |
| Rasviyo Connect V4.0 Provider-Aware & Swiggy MCP | `backend/test/rasviyo-connect-v4.test.ts` | 8 | PASS |
| Rasviyo Connect Universal Website Engine E2E | `backend/test/rasviyo-connect.test.ts` | 5 | PASS |
| **TOTAL** | **7 suites** | **52 / 52** | **100% PASS (0 failures)** |

## 2. TypeScript Typecheck Verification

| Workspace | Command | Errors |
|---|---|---|
| `@rasviyo/api` (`backend`) | `tsc --noEmit` | 0 |
| `@rasviyo/frontend` (`frontend`) | `tsc --noEmit` | 0 |
| `@rasviyo/connect-sdk` (`packages/rasviyo-connect-sdk`) | `tsc --noEmit` | 0 |

## 3. Measured 120-Website Load Test Benchmark

Script: `npm --workspace backend run load-test:connect` (`backend/scripts/load-test-connect.ts`)

| Metric | Measured Result |
|---|---|
| Configured Connected Websites | **120** |
| Synced Food Items | **600** |
| Full Onboarding + Sync + Publish (120 sites) | **470.2 ms** (`255.2 websites/sec`, P50 `68.9 ms`, P95 `145.74 ms`, P99 `180.45 ms`) |
| Unified Catalog Discovery (50 queries) | **P50 `9.84 ms`**, **P95 `11.55 ms`**, **P99 `11.71 ms`** |
| 120 Concurrent Live-Verified Idempotent Orders | **120 / 120 succeeded (0% error)** in `230.3 ms` (`521 orders/sec`, P50 `30.15 ms`, P95 `72.54 ms`, P99 `83.76 ms`) |
| Node.js Worker Memory Footprint | **36.6 MB heapUsed** / **180.6 MB RSS** |

## 4. Failure & Edge-Case Coverage Verified
- Invalid/expired credentials, forged HMAC webhook signatures (`401`), TOTP replay attacks, customer RBAC bypass attempts (`403`).
- SSRF internal/private/loopback URL rejection (`422 SSRF_BLOCKED`).
- Unsupported capability rejection (`422 UNSUPPORTED_CAPABILITY`) on referral-only providers without fake order success.
- Missing SDK / WAF 403 / unknown website / unreachable host honest status classification.
- Stale price (`409 STALE_PRICE`) & out-of-stock (`409 ITEM_UNAVAILABLE`) auto-refresh during checkout.
- Upstream order outage post-payment automatic refund recovery (`REFUNDED`).
- Duplicate `Idempotency-Key` order prevention, duplicate external webhook ignoring, and 20-state order machine rejection of out-of-order regressions (`409 INVALID_ORDER_TRANSITION`).
- Invalid/incomplete imported menu items queued into `import_review_queue` instead of silently dropped.
- Sync job exponential backoff → Dead-Letter Queue → Admin replay, distributed lock lease contention, and stale-data checkout guard.
- AI prompt-injection pattern stripping and secret redaction.
