# Rasviyo Mobile — Verification & Test Report

**Date**: 19 December 2026  
**Project**: `rasviyo-mobile` (`Rasviyo — One App. Endless Flavours.`)  
**Reference Viewport**: iPhone 16 Pro (`402 × 874` logical pt @ 2x)

---

## 1. Automated Verification Summary

| Check | Command | Result | Details |
|---|---|---|---|
| Dependency Installation | `npm install --legacy-peer-deps` | **PASS** | Clean lockfile generated (`package-lock.json`, 995 packages) |
| TypeScript Type Check | `npx tsc --noEmit` | **PASS** | 0 errors across all source & test files |
| Screen Inventory & Asset Audit | `node scripts/check-inventory.mjs` | **PASS** | Verified 200/200 unique screen IDs (`R001`–`R200`), 200 mapped source files, and all local image/font/SVG assets |
| Unit, Integration & Component Tests | `npm test -- --watchman=false` | **PASS** | **6 / 6 suites passed, 15 / 15 tests passed** |
| Expo Web Bundle Compilation | `npx expo start --web --port 8089` | **PASS** | Metro compiled 2,359 modules with 0 bundling/runtime errors |
| Live Interactive Visual QA (402×874) | Headless Chrome CDP @ `402×874 @2x` | **PASS** | Navigated Welcome, Login, Home, Search, Offers, Orders, Live Order Tracking, Profile, Client Approval Gallery, Price Comparison, Restaurant Detail, Food Customization, Cart, Checkout, and Payment |

---

## 2. Jest Automated Test Coverage

1. `tests/unit/currency.test.ts` — Integer-paise INR formatting, variant/add-on price math, percentage/flat coupon caps, GST calculation, and zero floating-point rounding drift.
2. `tests/unit/validation.test.ts` — Zod validation for Indian mobile numbers, 6-digit OTPs, PIN codes, and registration profiles.
3. `tests/unit/screenInventory.test.ts` — Enforces exact `R001`–`R200` uniqueness, coverage across all 10 groups (`Group A`–`Group J`), and route/file metadata completeness.
4. `tests/integration/cartStore.test.ts` — Dynamic cart additions, quantity steppers, coupon application, invalid coupon handling, and cross-restaurant conflict confirmation (ensuring selections are never silently deleted).
5. `tests/integration/customerJourney.test.ts` — End-to-end location serviceability resolution, Rasviyo Connect multi-platform offer comparison, cart billing, and demo-mode order placement.
6. `tests/components/uiComponents.test.tsx` — Rendering and interaction checks for core design-system components (`AppButton`, `PriceText`, `RatingBadge`, `QuantityStepper`, `EmptyState`).

---

## 3. Visual QA Findings & Fixes Applied

- **SegmentedTabs 5-Tab Truncation (Fixed)**: During 402×874 visual review of `ClientApprovalGalleryScreen`, the 5th state-preview tab (`Success`) ellipsized to `Succe...`. Updated `src/components/layout/SegmentedTabs.tsx` to use compact badge typography and tight horizontal padding when rendering 4+ segments so all five labels (`Live`, `Loading`, `Empty`, `Error`, `Success`) render crisply with zero clipping.
- **No Fake Phone Chrome**: Confirmed every screen renders native edge-to-edge mobile layout without simulated device frames or fake status bars.
- **Accessible Typography & Contrast**: Verified charcoal `#18201D` text on `#FFFFFF` / `#FFF8F1` surfaces, readable `#E95120` orange primary CTAs, and crisp food photography with proper aspect ratios.

---

## 4. Captured Screenshots (`docs/screenshots/`)

- `R003-welcome.png` — Welcome Screen (`Good food. Great moments.`, Hindi toggle, hero imagery, 3 actions)
- `R008-login.png` — Sign in to Rasviyo (Mobile OTP / Email tabs, `+91` phone input, demo OTP disclosure)
- `R043-home.png` — Customer Home (Location header, search bar, promo carousel, cuisine icons, quick filters, Rasviyo Connect card, featured restaurants, 5-tab bottom navigation)
- `R074-price-comparison.png` — Rasviyo Connect Multi-Platform Price Comparison
- `R081-search.png` — Search, Recent Searches, Popular on Rasviyo, Filters & Sort
- `R097-restaurant-detail.png` — Restaurant Details & Menu
- `R105-food-customization.png` — Food Item Customization (Variants, Add-ons, Special Instructions, dynamic INR total)
- `R119-cart.png` — Shopping Cart & Dynamic Integer-Paise Bill Breakdown
- `R134-checkout.png` — Checkout, Address Verification & Delivery Scheduling
- `R143-payment.png` — Payment Method Selection (UPI, Card, COD, Wallet)
- `R154-order-tracking.png` — Live Order Tracking, Timeline, Delivery Partner & Verification Code
- `R171-orders.png` — My Orders (`Current`, `Completed`, `Cancelled` tabs)
- `R183-profile.png` — Customer Profile & Account Menu
- `R187-offers.png` — Offers, Rewards & Active Coupons
- `approval-gallery-200.png` — 200-Screen Client Approval Gallery (`R001`–`R200`)

---

## 5. Explicitly Reported Unexecuted Runtime Checks

The following native device runtime checks could not be executed in this headless macOS workspace environment and should be run on a workstation with Android Studio / Xcode Simulator & Maestro CLI installed:

1. **Android Emulator / Physical Android Device Runtime** (`npx expo run:android` / EAS Android development build) — no Android Emulator AVD or USB device was attached in this environment.
2. **iOS Simulator / Physical iOS Device Runtime** (`npx expo run:ios` / EAS iOS development build) — no booted Xcode iOS Simulator was available in this session.
3. **Maestro Native E2E Execution** (`maestro test tests/e2e/customer-checkout.yaml`) — E2E flow specification is authored and ready; requires Maestro CLI + booted Android/iOS simulator to execute natively.
4. **Production Live Payment Gateway & Live Rider GPS Telemetry** — live third-party payment settlements and live rider coordinates depend on production merchant credentials and active rider telemetry on the Rasviyo Connect backend; demo/fallback modes are explicitly labeled in-app.
