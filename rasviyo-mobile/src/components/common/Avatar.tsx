import React from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText } from '@/components/common/AppText';
import { ImageWithFallback } from '@/components/common/ImageWithFallback';
import { colors, dimensions } from '@/theme';

export interface AvatarProps {
  name?: string;
  imageUri?: string;
  size?: number;
}

export function Avatar({ name = 'RS', imageUri, size = dimensions.standardAvatarSize }: AvatarProps) {
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

  if (imageUri) {
    return (
      <ImageWithFallback
        sourceKey={imageUri}
        style={{ width: size, height: size, borderRadius: size / 2 }}
      />
    );
  }

  return (
    <View style={[styles.circle, { width: size, height: size, borderRadius: size / 2 }]}>
      <AppText
        variant={size >= 70 ? 'screenTitle' : 'secondaryButton'}
        color={colors.primary}
      >
        {initials || 'RS'}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  circle: {
    backgroundColor: colors.primaryLight,
    borderWidth: 1,
    borderColor: '#FFD6BE',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
