# Rasviyo — Customer Mobile Application

**Rasviyo — One App. Endless Flavours.**

A production-structured React Native + Expo + TypeScript food delivery and multi-platform marketplace mobile application for Android and iOS, built on top of the Khana Khajana ecosystem and **Rasviyo Connect**.

> **Brand Notice**: `Rasviyo` is configured centrally in `src/config/brand.ts` as the approved working brand name pending formal trademark and domain clearance. Existing app bundle/package identifiers (`com.khanakhajana.app`) are preserved in `app.config.ts` until migration sign-off.

---

## Key Capabilities

- **Premium Rasviyo Light Design System**: Warm cream (`#FFF8F1`), pure white surfaces (`#FFFFFF`), high-contrast charcoal text (`#18201D`), and signature Rasviyo orange (`#E95120`) accents with `Plus Jakarta Sans` + `Inter` typography and Devanagari Hindi fallback.
- **Complete 200-Screen Inventory (`R001`–`R200`)**: Every customer screen and UI state across 10 functional groups (Splash/Auth, Location/Serviceability, Home/Discovery, Multi-Platform Rasviyo Connect, Search/Filters, Restaurant Menus/Customization, Cart/Checkout, Payments, Order Tracking, Orders/Profile/Rewards/Support/Settings) mapped in `src/constants/screenInventory.ts`, `SCREEN_INVENTORY.md`, and `PROJECT_TRACKER.md`.
- **46 Independent Reusable UI Components**: Modular library under `src/components/` using centralized theme tokens, accessible touch targets, safe areas, and global toast/dialog/bottom-sheet/loading feedback.
- **Dynamic Integer-Paise INR Billing**: Exact paise-level arithmetic in `src/utils/currency.ts` for item base prices, variants, add-ons, quantities, coupons, packaging fees, delivery fees, platform fees, GST, and rider tips — with cross-restaurant cart conflict confirmation and restart persistence.
- **Location-Driven Multi-Platform Marketplace**: Country → State → District → City → Locality / PIN / Map Pin resolution that dynamically scopes eligible platforms, serviceable restaurants, menus, and local offers through `src/integrations/rasviyo-connect/rasviyoConnectService.ts`.
- **English & Hindi Localization**: Instant runtime language switching (`en` / `hi`) in `src/localization/`.
- **Separate Client Approval Gallery**: Dedicated development review mode (`R001`–`R200` searchable catalog, Live/Loading/Empty/Error/Success state previews, approval status tracking, feedback logging, and JSON export), gated by `EXPO_PUBLIC_ENABLE_CLIENT_GALLERY`.

---

## Architecture Overview

```text
rasviyo-mobile/
├── App.tsx                     # Lightweight root entry point
├── app.config.ts               # Expo configuration (iOS, Android, Splash, Fonts)
├── eas.json                    # EAS Build profiles (development, preview, production)
├── .env.example                # Environment variable template
├── assets/                     # Branding, fonts, food/restaurant photography, SVGs
├── src/
│   ├── app/providers/          # SafeArea, QueryClient, GestureHandler, global feedback
│   ├── config/                 # Centralized brand & environment configuration
│   ├── navigation/             # 5-tab bottom navigation + typed native stack routes
│   ├── components/             # 46 reusable UI components (layout/cards/inputs/buttons/feedback/maps)
│   ├── features/               # 21 customer feature modules + separate Client Approval Gallery
│   ├── integrations/           # Rasviyo Connect multi-platform normalization layer
│   ├── services/               # Axios API client, SecureStore/AsyncStorage, backend connectors
│   ├── store/                  # Zustand stores (Auth, Location, Cart, Global App/Feedback)
│   ├── hooks/                  # TanStack Query hooks
│   ├── types/                  # Domain models & API types
│   ├── validation/             # Zod schemas
│   ├── constants/              # Local asset registry & 200-screen inventory
│   ├── utils/                  # Integer-paise INR calculations
│   ├── localization/           # English & Hindi translations
│   ├── theme/                  # Colors, typography, spacing, radius, shadows
│   └── mocks/                  # Offline/demo fallback marketplace data
├── tests/                      # Unit, component, integration, and Maestro E2E specs
├── docs/                       # Test report & 402×874 mobile screenshots
├── SCREEN_INVENTORY.md         # Full R001–R200 inventory
├── PROJECT_TRACKER.md          # Full per-screen engineering & approval tracker
├── AGENTS.md                   # Engineering guide for coding agents
└── CLAUDE.md                   # Quick project guide
```

---

## Setup & Running Locally

```bash
# 1. Install dependencies (lockfile included)
npm install

# 2. Configure environment (optional; sensible localhost defaults apply)
cp .env.example .env

# 3. Verify TypeScript, 200-screen inventory, and all local assets
npm run lint

# 4. Run automated Jest test suite
npm test -- --watchman=false

# 5. Start Expo development server
npm start
# Or launch platform-specific targets:
npm run android
npm run ios
npm run web
```

### Connecting to the Existing Khana Khajana Backend

Start the sibling backend server (`../backend`) on port `4000`, or set `EXPO_PUBLIC_API_BASE_URL` in `.env`. When the backend is reachable, authentication, restaurants, menus, cart pricing, orders, and Rasviyo Connect marketplace endpoints talk directly to the API. When offline or in demo mode, the app degrades gracefully with transparent demo indicators (e.g., demo OTP `123456` and simulated map disclaimer).

### End-to-End Testing (Maestro)

```bash
maestro test tests/e2e/customer-checkout.yaml
```
