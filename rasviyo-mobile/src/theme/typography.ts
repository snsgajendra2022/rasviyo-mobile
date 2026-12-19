import { Platform, type TextStyle } from 'react-native';

/**
 * Rasviyo Typography System (Specification Section 6)
 * Display/Headings/Amounts: Plus Jakarta Sans
 * Body/Labels/Forms: Inter
 * Hindi Devanagari fallback supported across Android, iOS, and Web.
 */
export const fontFamilies = {
  displayRegular: Platform.select({
    ios: 'PlusJakartaSans-Regular',
    android: 'PlusJakartaSans-Regular',
    default: '"Plus Jakarta Sans", "Noto Sans Devanagari", system-ui, -apple-system, sans-serif',
  }),
  displaySemiBold: Platform.select({
    ios: 'PlusJakartaSans-SemiBold',
    android: 'PlusJakartaSans-SemiBold',
    default: '"Plus Jakarta Sans", "Noto Sans Devanagari", system-ui, -apple-system, sans-serif',
  }),
  displayBold: Platform.select({
    ios: 'PlusJakartaSans-Bold',
    android: 'PlusJakartaSans-Bold',
    default: '"Plus Jakarta Sans", "Noto Sans Devanagari", system-ui, -apple-system, sans-serif',
  }),
  displayExtraBold: Platform.select({
    ios: 'PlusJakartaSans-ExtraBold',
    android: 'PlusJakartaSans-ExtraBold',
    default: '"Plus Jakarta Sans", "Noto Sans Devanagari", system-ui, -apple-system, sans-serif',
  }),
  bodyRegular: Platform.select({
    ios: 'Inter-Regular',
    android: 'Inter-Regular',
    default: '"Inter", "Noto Sans Devanagari", system-ui, -apple-system, sans-serif',
  }),
  bodyMedium: Platform.select({
    ios: 'Inter-Medium',
    android: 'Inter-Medium',
    default: '"Inter", "Noto Sans Devanagari", system-ui, -apple-system, sans-serif',
  }),
  bodySemiBold: Platform.select({
    ios: 'Inter-SemiBold',
    android: 'Inter-SemiBold',
    default: '"Inter", "Noto Sans Devanagari", system-ui, -apple-system, sans-serif',
  }),
  bodyBold: Platform.select({
    ios: 'Inter-Bold',
    android: 'Inter-Bold',
    default: '"Inter", "Noto Sans Devanagari", system-ui, -apple-system, sans-serif',
  }),
} as const;

export const typography = {
  splashLogo: {
    fontFamily: fontFamilies.displayExtraBold,
    fontSize: 36,
    fontWeight: '800',
    lineHeight: 44,
    letterSpacing: -0.6,
  } satisfies TextStyle,
  welcomeHeading: {
    fontFamily: fontFamilies.displayBold,
    fontSize: 30,
    fontWeight: '700',
    lineHeight: 38,
    letterSpacing: -0.4,
  } satisfies TextStyle,
  largeHeading: {
    fontFamily: fontFamilies.displayBold,
    fontSize: 26,
    fontWeight: '700',
    lineHeight: 34,
    letterSpacing: -0.3,
  } satisfies TextStyle,
  screenTitle: {
    fontFamily: fontFamilies.displayBold,
    fontSize: 22,
    fontWeight: '700',
    lineHeight: 28,
    letterSpacing: -0.2,
  } satisfies TextStyle,
  sectionHeading: {
    fontFamily: fontFamilies.displaySemiBold,
    fontSize: 18,
    fontWeight: '600',
    lineHeight: 25,
  } satisfies TextStyle,
  restaurantName: {
    fontFamily: fontFamilies.displayBold,
    fontSize: 17,
    fontWeight: '700',
    lineHeight: 24,
  } satisfies TextStyle,
  foodItemName: {
    fontFamily: fontFamilies.displaySemiBold,
    fontSize: 15,
    fontWeight: '600',
    lineHeight: 22,
  } satisfies TextStyle,
  body: {
    fontFamily: fontFamilies.bodyRegular,
    fontSize: 14,
    fontWeight: '400',
    lineHeight: 21,
  } satisfies TextStyle,
  bodyMedium: {
    fontFamily: fontFamilies.bodyMedium,
    fontSize: 14,
    fontWeight: '500',
    lineHeight: 21,
  } satisfies TextStyle,
  inputText: {
    fontFamily: fontFamilies.bodyRegular,
    fontSize: 15,
    fontWeight: '400',
    lineHeight: 22,
  } satisfies TextStyle,
  inputLabel: {
    fontFamily: fontFamilies.bodyMedium,
    fontSize: 13,
    fontWeight: '500',
    lineHeight: 19,
  } satisfies TextStyle,
  primaryButton: {
    fontFamily: fontFamilies.displaySemiBold,
    fontSize: 16,
    fontWeight: '600',
    lineHeight: 22,
  } satisfies TextStyle,
  secondaryButton: {
    fontFamily: fontFamilies.displaySemiBold,
    fontSize: 14,
    fontWeight: '600',
    lineHeight: 20,
  } satisfies TextStyle,
  supporting: {
    fontFamily: fontFamilies.bodyRegular,
    fontSize: 12,
    fontWeight: '400',
    lineHeight: 18,
  } satisfies TextStyle,
  statusBadge: {
    fontFamily: fontFamilies.bodySemiBold,
    fontSize: 11,
    fontWeight: '600',
    lineHeight: 16,
  } satisfies TextStyle,
  bottomNav: {
    fontFamily: fontFamilies.bodyMedium,
    fontSize: 11,
    fontWeight: '500',
    lineHeight: 16,
  } satisfies TextStyle,
  price: {
    fontFamily: fontFamilies.displayBold,
    fontSize: 18,
    fontWeight: '700',
    lineHeight: 24,
  } satisfies TextStyle,
  finalPayable: {
    fontFamily: fontFamilies.displayBold,
    fontSize: 26,
    fontWeight: '700',
    lineHeight: 34,
  } satisfies TextStyle,
} as const;

export type TypographyVariant = keyof typeof typography;
