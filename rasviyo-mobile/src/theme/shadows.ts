import { Platform, type ViewStyle } from 'react-native';

export const shadows: Record<'none' | 'xs' | 'sm' | 'md' | 'sheet', ViewStyle> = {
  none: {},
  xs: Platform.select({
    ios: {
      shadowColor: '#18201D',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.04,
      shadowRadius: 3,
    },
    android: { elevation: 1 },
    default: { boxShadow: '0 1px 3px rgba(24, 32, 29, 0.05)' } as ViewStyle,
  })!,
  sm: Platform.select({
    ios: {
      shadowColor: '#18201D',
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: 0.06,
      shadowRadius: 8,
    },
    android: { elevation: 2 },
    default: { boxShadow: '0 3px 10px rgba(24, 32, 29, 0.06)' } as ViewStyle,
  })!,
  md: Platform.select({
    ios: {
      shadowColor: '#18201D',
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.08,
      shadowRadius: 16,
    },
    android: { elevation: 4 },
    default: { boxShadow: '0 6px 18px rgba(24, 32, 29, 0.08)' } as ViewStyle,
  })!,
  sheet: Platform.select({
    ios: {
      shadowColor: '#18201D',
      shadowOffset: { width: 0, height: -4 },
      shadowOpacity: 0.1,
      shadowRadius: 18,
    },
    android: { elevation: 8 },
    default: { boxShadow: '0 -4px 20px rgba(24, 32, 29, 0.10)' } as ViewStyle,
  })!,
};
