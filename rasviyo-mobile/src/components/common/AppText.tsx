import React from 'react';
import { Text, type StyleProp, type TextProps, type TextStyle } from 'react-native';
import { colors, typography, type TypographyVariant } from '@/theme';

export interface AppTextProps extends TextProps {
  variant?: TypographyVariant;
  color?: string;
  align?: 'left' | 'center' | 'right';
  style?: StyleProp<TextStyle>;
}

export function AppText({
  variant = 'body',
  color = colors.primaryText,
  align,
  style,
  children,
  ...rest
}: AppTextProps) {
  return (
    <Text
      allowFontScaling
      style={[typography[variant], { color }, align ? { textAlign: align } : undefined, style]}
      {...rest}
    >
      {children}
    </Text>
  );
}
