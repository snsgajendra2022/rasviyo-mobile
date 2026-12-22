# ORDER_SYNC_SECURITY.md — Security Controls & Threat Model

## 1. Credential Storage & Transport
- **AES-256-GCM Vault:** All restaurant `apiSecretEnc` and `webhookSecretEnc` values are encrypted at rest via `backend/src/domain/secrets.ts` using `RASVIYO_MASTER_ENCRYPTION_KEY`. Plaintext secrets are never returned by APIs or written to logs.
- **Log Redaction:** `redactSecrets()` scrubs tokens, keys, authorization headers, and secret strings before persisting error messages in `order_sync_attempts` or `order_sync_dead_letter`.
- **Sensitive Payment Data Scrubbing:** `sanitizePayloadForOutbound()` recursively strips `cardNumber`, `cvv`, `cvc`, `cardPin`, `expiry`, `pan`, `bankAccount`, `rawCard`, and similar sensitive payment fields before any outbound request. Only minimal fulfillment customer info (name, contact phone, delivery address) is transmitted.

## 2. SSRF Protection (`assertSsrfAllowed`)
- Every outbound connector HTTP call (`validateConnection`, `discoverCapabilities`, `fetchMenu`, `getLiveQuote`, `createOrder`, `getOrder`, `getOrderStatus`, `updateOrder`, `cancelOrder`, `synchronizePayment`) passes through `validateConnectorEndpoint()` (`backend/src/domain/integrations.ts`) requiring `https:` and blocking loopback, link-local (`169.254.169.254`), RFC-1918 private ranges (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`), `.local`, and `.internal`.
- Loopback (`127.0.0.1` / `localhost`) is **strictly blocked** for non-sandbox production websites and allowed **only** when explicitly configured via `isSandbox: true` or `RASVIYO_ALLOW_PRIVATE_INTEGRATIONS=true`.

## 3. Webhook Verification & Anti-Replay
- Constant-time HMAC-SHA256 verification (`crypto.timingSafeEqual`) over `${timestamp}.${rawBody}`.
- Strict **300-second** timestamp replay window (`X-Rasviyo-Timestamp`).
- Persistent `eventId` deduplication prevents replay even within the 300-second window.

## 4. Tenant Isolation & RBAC
- **Super Admin / Ops:** Admin Order Sync control endpoints require `SUPER_ADMIN` or `OPS_ADMIN` (Super Admin enforces RFC 6238 TOTP MFA).
- **Partner POS:** Outlet scoping (`hasOutletScope`) prevents cross-restaurant order reads or status mutations (`403 ACCESS_DENIED`).
- **Customer SSE:** `GET /api/v1/orders/:id/stream` verifies `order.customerId === req.user.id` (`403` otherwise).
- **Inbound Webhooks:** Mismatched `tenantId` vs `website.tenantId` is rejected with `403 CROSS_TENANT_ACCESS_DENIED`.

## 5. AI Guardrails
- AI-assisted discovery proposes field mappings and catalog extraction only; it never fabricates credentials, bypasses authentication/WAF/CAPTCHA, invents endpoints, or authorizes order-enabled status without verified capabilities.
