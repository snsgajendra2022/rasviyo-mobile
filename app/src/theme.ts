export const colors = {
  primary: '#E95120',
  primaryDark: '#D34216',
  primarySoft: '#FFF0E5',
  canvas: '#FAFAFA',
  surface: '#FFFFFF',
  surfaceSecondary: '#F5F6F8',
  ink: '#18201D',
  inkSecondary: '#667085',
  inkMuted: '#98A2B3',
  accent: '#F59E0B',
  accentSoft: '#FFFAEB',
  success: '#16803D',
  successSoft: '#ECFDF3',
  error: '#DC2626',
  errorSoft: '#FEF2F2',
  warning: '#B45309',
  warningSoft: '#FFFAEB',
  info: '#2563EB',
  line: '#EAEAEA',
  divider: '#F0F0F0',
  veg: '#16803D',
  nonVeg: '#DC2626',
  egg: '#B45309',
  // Legacy aliases
  plum: '#502B57',
  plumDark: '#351C3B',
  saffron: '#F4B54B',
  secondary: '#625B63',
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 18,
  xl: 24,
  pill: 999,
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
} as const;

export const brand = {
  name: 'Rasviyo',
  tagline: 'One App. Endless Flavours.',
  welcomeTitle: 'Good food. Great moments.',
  welcomeBody: 'Discover your favourite restaurants and endless flavours, all in one app.',
} as const;

export const typography = {
  display: { fontSize: 30, lineHeight: 38, fontWeight: '700' as const },
  screenTitle: { fontSize: 22, lineHeight: 28, fontWeight: '700' as const },
  section: { fontSize: 18, lineHeight: 25, fontWeight: '600' as const },
  body: { fontSize: 14, lineHeight: 21, fontWeight: '400' as const },
  button: { fontSize: 16, lineHeight: 22, fontWeight: '600' as const },
} as const;
