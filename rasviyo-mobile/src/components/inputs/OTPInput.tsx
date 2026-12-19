import React, { useRef } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { AppText } from '@/components/common/AppText';
import { colors, radius, spacing, typography } from '@/theme';

export interface OTPInputProps {
  value: string;
  onChange: (code: string) => void;
  length?: number;
  error?: string;
}

export function OTPInput({ value, onChange, length = 6, error }: OTPInputProps) {
  const refs = useRef<(TextInput | null)[]>([]);
  const digits = Array.from({ length }, (_, idx) => value[idx] ?? '');

  const handleDigitChange = (text: string, index: number) => {
    const cleaned = text.replace(/\D/g, '');
    // Full OTP paste support
    if (cleaned.length > 1) {
      const next = cleaned.slice(0, length);
      onChange(next);
      refs.current[Math.min(next.length, length - 1)]?.focus();
      return;
    }

    const nextDigits = [...digits];
    nextDigits[index] = cleaned;
    onChange(nextDigits.join(''));
    if (cleaned && index < length - 1) {
      refs.current[index + 1]?.focus();
    }
  };

  const handleKeyPress = (key: string, index: number) => {
    if (key === 'Backspace' && !digits[index] && index > 0) {
      refs.current[index - 1]?.focus();
    }
  };

  return (
    <View>
      <View style={styles.row}>
        {digits.map((digit, index) => (
          <TextInput
            key={index}
            ref={(el) => {
              refs.current[index] = el;
            }}
            value={digit}
            onChangeText={(txt) => handleDigitChange(txt, index)}
            onKeyPress={({ nativeEvent }) => handleKeyPress(nativeEvent.key, index)}
            keyboardType="number-pad"
            maxLength={length}
            textContentType="oneTimeCode"
            accessibilityLabel={`OTP digit ${index + 1}`}
            style={[
              styles.box,
              Boolean(digit) && styles.boxFilled,
              Boolean(error) && styles.boxError,
            ]}
          />
        ))}
      </View>
      {error ? (
        <AppText variant="supporting" color={colors.error} style={styles.errorText}>
          {error}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.xs,
  },
  box: {
    flex: 1,
    minHeight: 54,
    maxWidth: 54,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    textAlign: 'center',
    ...typography.screenTitle,
    color: colors.primaryText,
  },
  boxFilled: {
    borderColor: colors.primary,
    backgroundColor: colors.warmBackground,
  },
  boxError: {
    borderColor: colors.error,
    backgroundColor: colors.errorBackground,
  },
  errorText: { marginTop: spacing.xs, textAlign: 'center' },
});
