# Khana Khajana — Platform Onboarding & Authorization Guide

## 1. Commercial & Legal Authorization Rules
- **No unauthorized scraping or private API bypasses.** Proprietary marketplaces (Swiggy, Zomato, etc.) are listed in **Available Integrations** with status `PENDING_AUTHORIZATION`.
- Where direct ordering APIs are not commercially authorized, configure the integration under **Model D (`REFERRAL_EXTERNAL`)** with approved referral/external checkout URLs and pricing disclaimers.
- Clearly distinguish **Demo Sandbox** (`isSandbox: true`, `authorizationStatus: 'SANDBOX_DEMO'`) from live commercial integrations (`isSandbox: false`, `authorizationStatus: 'AUTHORIZED'`).

## 2. Step-by-Step Onboarding in Super Admin Portal
1. Sign in as **Super Admin** (`gajendra.rawat@snssystem.com` + password + 6-digit TOTP authenticator code).
2. Open **Platform Integrations → Screen 03 (Available Integrations)** or **Screen 04 (Add New Platform)**.
3. Fill Basic Information, select the Adapter, set Authorization Status, configure HTTPS API Base URL (SSRF guard blocks HTTP and private/local hosts), enter credentials (encrypted with AES-256-GCM immediately), choose Ordering Models (A–E), Capabilities (15 flags), and Initial City/PIN coverage.
4. Open **Screen 10 (Webhook Configuration)** to set the signing secret and require `x-platform-signature` HMAC-SHA256 verification.
5. Open **Screen 33 (Integration Testing Console)** and run `testConnection`, `authenticate`, `fetchRestaurants`, and `fetchFoodItems`. Confirm unsupported capabilities return controlled `422 UNSUPPORTED_CAPABILITY`.
6. Open **Screen 15 (Location Mapping & Geo)** to map exact Cities, Localities, PIN Codes, and Delivery Zones.
7. Run a `FULL` sync from **Screen 23 (Retry Management)**, then approve any pending duplicate restaurant matches in **Screen 12** and external categories in **Screen 14**.
8. Configure commission rules in **Screen 25** with effective dates and agreement references.
9. Flip status from Sandbox/Pending to `AUTHORIZED` and enable in **Screen 31** once commercial sign-off and live credentials are verified.
