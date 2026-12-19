# Khana Khajana: Login IDs (local sandbox only)

Do not use these credentials in production. Rotate them and load the real values from a secret manager.

## Super Admin (password + authenticator code)

| Field | Value |
| --- | --- |
| Email | `gajendra.rawat@snssystem.com` |
| Mobile | `+919800000001` (OTP sign-in is blocked for this account) |
| Password | `SuperKhana@2026!` |
| Roles | `SUPER_ADMIN` (includes `OPS_ADMIN`, `DISPATCH`, `SUPPORT`, `FINANCE`) |
| Session length | 8 hours |
| TOTP secret (base32) | `WVEZHUSH2ISQE6DLKO4N7INECKYJD3Z2` |

**Set up the authenticator once:**

1. Open Google Authenticator, Authy, or 1Password. Choose "Add account" → "Enter a setup key".
2. Account name: `Khana Khajana - gajendra.rawat@snssystem.com`. Key: `WVEZHUSH2ISQE6DLKO4N7INECKYJD3Z2`. Type: time-based. Digits: 6. Period: 30 seconds.
3. Or add it by URI: `otpauth://totp/Khana%20Khajana:gajendra.rawat%40snssystem.com?secret=WVEZHUSH2ISQE6DLKO4N7INECKYJD3Z2&issuer=Khana%20Khajana&algorithm=SHA1&digits=6&period=30`

**Sign in:** enter the email and password, then the 6-digit code from the app. Each code works once.

The values come from `backend/.env` (`SUPER_ADMIN_PASSWORD`, `SUPER_ADMIN_TOTP_SECRET`). On every backend start, the stored account is re-synced to those values.

## Other seeded accounts (password login)

| Role | Email | Mobile | Password |
| --- | --- | --- | --- |
| Customer | `aarav@khanakhajana.in` | `+919876543210` | `Customer@123` |
| Restaurant partner (owner) | `partner@khanakhajana.in` | `+919811112222` | `Partner@123` |
| Rider | `rider@khanakhajana.in` | `+919833334444` | `Rider@123` |
| Ops and finance admin | `admin@khanakhajana.in` | `+919855556666` | `Admin@123` |
| Finance approver | `finance@khanakhajana.in` | `+919877778888` | `Finance@123` |

## Mobile OTP (sandbox)

Request an OTP for any seeded mobile number and enter `123456`. OTP sign-in is blocked for MFA-protected accounts (the super admin).

Super admin login:

Email: gajendra.rawat@snssystem.com
Password: SuperKhana@2026!
Second step: a 6-digit code from an authenticator app (Google Authenticator, Authy, or 1Password)