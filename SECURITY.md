# SECURITY.md — Rasviyo AI Connect Enterprise Security Architecture

## 1. Authentication, MFA & RBAC
- **Super Admin Protection**: Mandatory password + RFC 6238 TOTP MFA (`backend/src/domain/mfa.ts`) with single-use TOTP replay blocking; Super Admin cannot sign in via OTP shortcuts or `x-demo-user-id` impersonation.
- **Role-Based Access Control (RBAC)**: Strict enforcement across `SUPER_ADMIN`, `OPS_ADMIN`, `PARTNER_OWNER`, `PARTNER_MANAGER`, `PARTNER_KITCHEN`, `RIDER`, and `CUSTOMER`. Customers and unauthorized roles receive `403` on admin/partner credentials and marketplace settings.
- **Multi-Tenant & Outlet Isolation**: Partner endpoints verify outlet scope (`hasOutletScope`); multi-tenant hub calls pass `X-Rasviyo-Tenant-Id` and isolate external entities by `(connector_id, tenant_id, branch_id, entity_type, external_entity_id)`.

## 2. Credential Vault & Encryption
- **Authenticated Encryption at Rest**: All stored API secrets, OAuth tokens, and webhook signing secrets are encrypted using **AES-256-GCM** with unique per-record random IVs and authentication tags (`backend/src/domain/secrets.ts`, envelope prefix `enc:v1:`).
- **Master Key Management**: Uses `RASVIYO_MASTER_ENCRYPTION_KEY` (64-hex-char 256-bit key; integrate AWS KMS / GCP KMS / HashiCorp Vault in production).
- **Zero Secret Leakage**: APIs return masked previews only (`••••1234`), never plaintext secrets. `redactSecrets()` scrubs secrets from logs and AI prompts.
- **Atomic Credential Rotation & Revocation**: Supported via `POST /api/v1/admin/connect/websites/:id/credentials/rotate` and `/revoke`.

## 3. Network, SSRF & Webhook Security
- **SSRF Protection**: `validateConnectorEndpoint()` and `validateConnectWebsiteUrl()` validate URL schemes, block cloud metadata IPs (`169.254.169.254`), link-local, private RFC1918 networks, and loopback hosts in production.
- **Signed Requests & Webhooks**: Outbound and inbound connector calls use `HMAC-SHA256(secret, "${timestamp}.${rawBody}")` with constant-time comparison and a 300-second replay window.
- **No Unauthorized Bypass**: Rasviyo AI Connect never bypasses CAPTCHA, MFA, WAF, or access controls, and never fabricates third-party credentials.

## 4. AI Security & Prompt-Injection Protection
- **Untrusted Input Isolation**: External website HTML and API docs are sanitized through `sanitizeUntrustedTextForAi()` (`backend/src/domain/enterpriseConnectEngine.ts`), stripping script tags, prompt-injection directives, and accidental secret patterns (`sk-...`, `rsv_live_...`, `Bearer ...`) before enclosing inside `<UNTRUSTED_EXTERNAL_DATA>` tags.
- **Deterministic Boundaries**: AI never authorizes payments, modifies prices, creates production orders, or auto-deploys code without explicit human review.
- **Telemetry**: Prompt injection flags and token/cost usage are audited under `GET /api/v1/admin/connect/ai/usage`.
