# CLAUDE.md — Rasviyo Mobile Project Guide

This repository contains **Rasviyo** (`One App. Endless Flavours.`), a React Native (Expo + TypeScript) customer food delivery and multi-platform marketplace mobile application transforming the Khana Khajana customer experience.

## Quick Reference

| Area | Location |
|---|---|
| Entrypoint | `App.tsx`, `index.js`, `app.config.ts` |
| Branding & Env | `src/config/brand.ts`, `src/config/env.ts` |
| Design System | `src/theme/{colors,typography,spacing,shadows,index}.ts` |
| Currency (Integer Paise) | `src/utils/currency.ts` |
| Localization (`en` / `hi`) | `src/localization/{en,hi,index}.ts` |
| Navigation (5 Tabs + Stack) | `src/navigation/RootNavigator.tsx`, `src/navigation/types.ts` |
| Reusable UI Kit (46 components) | `src/components/{layout,buttons,inputs,common,cards,feedback,maps}/` |
| Feature Screens (200 IDs `R001`–`R200`) | `src/features/*` & `src/constants/screenInventory.ts` |
| Rasviyo Connect Layer | `src/integrations/rasviyo-connect/rasviyoConnectService.ts` |
| Backend API Client | `src/services/{apiClient,customerApi,storage}.ts` |
| Zustand State Stores | `src/store/{useAuthStore,useLocationStore,useCartStore,useAppStore}.ts` |
| Validation (Zod) | `src/validation/schemas.ts` |
| Client Approval Gallery | `src/features/gallery/ClientApprovalGalleryScreen.tsx` |
| Automated Tests | `tests/{unit,integration,components,e2e}/` |

## Conventions

1. **Always run `npm run lint` and `npm test -- --watchman=false`** after substantive edits.
2. **Use centralized tokens** from `src/theme` and shared components from `src/components` — do not duplicate styles or business logic across screens.
3. **Preserve integer-paise financial math** in `src/utils/currency.ts` for all subtotal, variant, add-on, discount, packaging, delivery, platform fee, tax, and tip calculations.
4. **Honest Demo & Connectivity Labels**: When the Khana Khajana backend (`EXPO_PUBLIC_API_BASE_URL`, default `http://localhost:4000/api/v1`) is unreachable, services degrade gracefully to curated seed data and clearly disclose demonstration mode (e.g., demo OTP `123456`, simulated tracking map label).
5. **Keep sibling monorepo projects untouched** (`../backend`, `../frontend`, `../app`).
