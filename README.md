# Khana Khajana (Blueprint v1.1)

Original India-first multi-restaurant food delivery, dining reservations, and connected marketplace platform.

## Project Structure
- `backend/` — Express + TypeScript REST API (`/api/v1`) with server-authoritative pricing, state machines, idempotency, double-entry ledger, table reservations, Integration Hub, and automated tests.
- `frontend/` — Web Portal (`http://localhost:3000`) for Customer Discovery, Dine-in, Orders, Partner Portal, Operations & Integration Hub, OTP Login, and Public Privacy/Deletion.
- `app/` — React Native / Expo mobile app (iOS & Android) for Customer, Dining, Partner, Rider, and Operations workspaces.
- `packages/` — Shared `design-tokens`, `domain-types`, and `localization` (English & Hindi).

## Run Locally

```bash
# 1. Start Backend API (http://localhost:4000)
npm run dev:backend

# 2. Start Web Frontend (http://localhost:3000)
npm run dev:frontend

# 3. Start Mobile App (Expo iOS & Android)
npm run dev:app
```

### Physical Phone Testing
When running on a physical Android/iOS phone via Expo Go, pass your Mac's LAN IP so the mobile app can reach the backend:
```bash
EXPO_PUBLIC_API_URL=http://192.168.1.58:4000 npm run dev:app
```

### Verification
```bash
npm run typecheck
npm test
```
