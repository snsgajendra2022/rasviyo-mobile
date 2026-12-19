/**
 * Khana Khajana — Original Design Tokens (Blueprint 02-UI-UX.md)
 * Warm ivory surfaces, deep plum identity, muted saffron accents.
 */
export const colors = {
  primary: '#502B57',
  primaryDark: '#351C3B',
  primarySoft: '#F4EAF5',
  canvas: '#FBF8F1',
  surface: '#FFFFFF',
  ink: '#231D25',
  inkSecondary: '#625B63',
  inkMuted: '#8D858D',
  accent: '#F4B54B',
  accentSoft: '#FFF1D5',
  success: '#166D47',
  successSoft: '#E6F4EC',
  error: '#AE303B',
  errorSoft: '#FCEBEE',
  warning: '#865700',
  warningSoft: '#FFF4DE',
  line: '#E7E1DA',
  veg: '#166D47',
  nonVeg: '#AE303B',
  egg: '#865700',
  // Legacy aliases for compatibility
  plum: '#502B57',
  plumDark: '#351C3B',
  saffron: '#F4B54B',
  secondary: '#625B63',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
  huge: 40,
  mega: 48,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 18,
  xl: 24,
  pill: 999,
} as const;

export const typography = {
  h1: { fontSize: 28, lineHeight: 34, fontWeight: '800' as const },
  h2: { fontSize: 24, lineHeight: 30, fontWeight: '800' as const },
  h3: { fontSize: 20, lineHeight: 26, fontWeight: '700' as const },
  h4: { fontSize: 18, lineHeight: 24, fontWeight: '700' as const },
  body: { fontSize: 16, lineHeight: 22, fontWeight: '400' as const },
  bodyBold: { fontSize: 16, lineHeight: 22, fontWeight: '700' as const },
  small: { fontSize: 14, lineHeight: 20, fontWeight: '400' as const },
  smallBold: { fontSize: 14, lineHeight: 20, fontWeight: '700' as const },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: '600' as const },
} as const;

export const layout = {
  controlMinHeight: 48,
  controlMinWidth: 48,
  horizontalPadding: 16,
  tabletBreakpoint: 600,
  maxContentWidth: 960,
} as const;

export const shadow = {
  card: {
    shadowColor: '#231D25',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.07,
    shadowRadius: 12,
    elevation: 2,
  },
} as const;
