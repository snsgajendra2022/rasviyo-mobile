# AGENTS.md — Rasviyo Mobile Engineering Guidelines

This file provides repository-specific guidance for AI coding agents working on the **Rasviyo** React Native + Expo + TypeScript customer mobile application (`rasviyo-mobile/`).

## Brand & Product Scope

- **Working Brand Name**: `Rasviyo` (pending formal trademark and domain clearance)
- **Tagline**: `One App. Endless Flavours.`
- **Centralized Branding**: Never hardcode brand strings across components. Always read from `src/config/brand.ts`.
- **Package Identifiers**: Keep `com.khanakhajana.app` in `app.config.ts` until formal app-store migration approval is granted.
- **Preserved Monorepo Services**: Do not alter or delete the sibling Khana Khajana backend (`../backend`), web frontend (`../frontend`), or restaurant/delivery apps (`../app`).

## Design System Rules

- **Theme Tokens**: Use only `src/theme/{colors,typography,spacing,shadows,index}.ts`.
  - Primary Orange: `#E95120`, Primary Dark: `#D34216`, Primary Light: `#FFF0E5`
  - Warm Cream: `#FFF8F1`, App Background: `#FAFAFA`, Surface: `#FFFFFF`, Surface Secondary: `#F5F6F8`
  - Primary Text: `#18201D`, Secondary Text: `#667085`, Muted Text: `#98A2B3`
- **Typography**: `Plus Jakarta Sans` for branding/headings/prices; `Inter` for body/forms/labels; Devanagari system fallback for Hindi (`hi`). Use `<AppText variant="..." />` rather than inline `fontSize` overrides.
- **Responsive Layout**: Reference viewport is iPhone 16 Pro (`402 × 874` pt), supporting widths `320`–`440` dp with `SafeAreaView` (`AppScreen`), native keyboard avoidance, and minimum touch targets (`44` dp iOS / `48` dp Android). Never render fake phone frames or simulated status bars.

## Financial & Marketplace Integrity

- **Integer Paise Math**: All INR calculations MUST run through `src/utils/currency.ts` (`calculateBillBreakdown`, `formatPaise`, `computeUnitPricePaise`). Never use floating-point rupee arithmetic or hardcoded totals.
- **Cart Safety**: Switching restaurants or incompatible platform offers must request explicit user confirmation via the global `ConfirmDialog` (`useCartStore` + `useAppStore`).
- **Rasviyo Connect**: Consume normalized marketplace data from `src/integrations/rasviyo-connect/rasviyoConnectService.ts`. Never embed third-party marketplace credentials inside the mobile app. Never fabricate live rider GPS coordinates or external order confirmations; clearly label demo/simulated maps and fallback states.

## Screen Inventory & Client Approval Gallery

- Every screen/state in `R001`–`R200` is registered in `src/constants/screenInventory.ts` and indexed in `SCREEN_INVENTORY.md` and `PROJECT_TRACKER.md`.
- Keep the **Client Approval Gallery** (`src/features/gallery/ClientApprovalGalleryScreen.tsx`) strictly gated behind `env.enableClientGallery` so production builds never expose review/admin controls.

## Verification Commands

```bash
npm run lint                       # TypeScript strict check + 200-screen & local asset verification
npm test -- --watchman=false       # Jest unit, store, integration, and component tests
npx expo start --web               # Local web runtime preview
```
