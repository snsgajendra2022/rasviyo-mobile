/**
 * Rasviyo Approved Color Palette (Specification Section 5)
 * Predominantly white surfaces, warm cream highlights, vibrant orange primary actions.
 */
export const colors = {
  primary: '#E95120',
  primaryDark: '#D34216',
  primaryLight: '#FFF0E5',
  warmBackground: '#FFF8F1',
  appBackground: '#FAFAFA',
  surface: '#FFFFFF',
  surfaceSecondary: '#F5F6F8',
  primaryText: '#18201D',
  secondaryText: '#667085',
  mutedText: '#98A2B3',
  border: '#EAEAEA',
  divider: '#F0F0F0',
  success: '#16803D',
  successBackground: '#ECFDF3',
  warning: '#B45309',
  warningBackground: '#FFFAEB',
  error: '#DC2626',
  errorBackground: '#FEF2F2',
  information: '#2563EB',
  informationBackground: '#EFF6FF',
  starRating: '#F59E0B',
  white: '#FFFFFF',
  black: '#000000',
  overlay: 'rgba(24, 32, 29, 0.52)',
  veg: '#16803D',
  nonVeg: '#DC2626',
  egg: '#B45309',
} as const;

export type ColorToken = keyof typeof colors;
