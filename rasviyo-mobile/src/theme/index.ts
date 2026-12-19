export { colors, type ColorToken } from './colors';
export { fontFamilies, typography, type TypographyVariant } from './typography';
export { dimensions, radius, spacing } from './spacing';
export { shadows } from './shadows';

import { colors } from './colors';
import { shadows } from './shadows';
import { dimensions, radius, spacing } from './spacing';
import { fontFamilies, typography } from './typography';

export const theme = {
  colors,
  typography,
  fontFamilies,
  spacing,
  radius,
  dimensions,
  shadows,
} as const;

export type RasviyoTheme = typeof theme;
