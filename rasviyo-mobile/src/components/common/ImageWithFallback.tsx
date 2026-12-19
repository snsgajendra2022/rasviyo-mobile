import React, { useState } from 'react';
import { Image, StyleSheet, View, type ImageStyle, type StyleProp } from 'react-native';
import { resolveImageSource } from '@/constants/assets';
import { colors } from '@/theme';

export interface ImageWithFallbackProps {
  sourceKey?: string;
  fallbackKey?: string;
  style?: StyleProp<ImageStyle>;
  resizeMode?: 'cover' | 'contain' | 'stretch' | 'center';
}

export function ImageWithFallback({
  sourceKey,
  fallbackKey = 'thali',
  style,
  resizeMode = 'cover',
}: ImageWithFallbackProps) {
  const [errored, setErrored] = useState(false);
  const src = errored
    ? resolveImageSource(fallbackKey)
    : resolveImageSource(sourceKey, fallbackKey);

  return (
    <View style={[styles.wrap, style]}>
      <Image
        source={src}
        resizeMode={resizeMode}
        onError={() => setErrored(true)}
        style={[StyleSheet.absoluteFillObject, { width: '100%', height: '100%' }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    overflow: 'hidden',
    backgroundColor: colors.warmBackground,
  },
});
