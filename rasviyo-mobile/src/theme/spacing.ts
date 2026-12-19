import { Platform } from 'react-native';

/**
 * Rasviyo Spacing & Component Dimension Tokens (Specification Sections 7 & 8)
 */
export const spacing = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
  xxxl: 40,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  sheet: 24,
  pill: 999,
} as const;

export const dimensions = {
  screenPaddingHorizontal: 16,
  primaryButtonHeight: 52,
  inputMinHeight: 52,
  touchTargetMin: Platform.OS === 'android' ? 48 : 44,
  navIconSize: 24,
  headerIconSize: 24,
  categoryImageSize: 68,
  foodThumbnailSize: 104,
  profileAvatarSize: 84,
  standardAvatarSize: 42,
  referenceViewport: { width: 402, height: 874 },
} as const;
