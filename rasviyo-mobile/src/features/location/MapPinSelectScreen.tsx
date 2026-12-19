import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { CheckCircle2 } from 'lucide-react-native';
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppButton } from '@/components/buttons/AppButton';
import { AppText } from '@/components/common/AppText';
import { AppHeader } from '@/components/layout/AppHeader';
import { AppScreen } from '@/components/layout/AppScreen';
import { MapView } from '@/components/maps/MapView';
import type { RootStackParamList } from '@/navigation/types';
import { useAppStore } from '@/store/useAppStore';
import { colors, radius, spacing } from '@/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'MapPinSelect'>;

/**
 * R032 Map Pin Selection & R033 Confirm Delivery Location
 */
export function MapPinSelectScreen({ navigation, route }: Props) {
  const [step, setStep] = useState<'pin' | 'confirm'>(route.params?.step ?? 'pin');
  const [coords, setCoords] = useState({ lat: 26.2124, lng: 78.1772 });
  const showToast = useAppStore((s) => s.showToast);

  return (
    <AppScreen scroll backgroundColor={colors.appBackground}>
      <AppHeader
        title={step === 'pin' ? 'Drop Location Pin' : 'Confirm Delivery Location'}
        onBack={() => navigation.goBack()}
      />
      <View style={styles.content}>
        <MapView
          mode="pin-select"
          height={290}
          pinCoords={coords}
          isSimulated
          onAdjustPin={() =>
            setCoords((c) => ({
              lat: Number((c.lat + 0.0012).toFixed(4)),
              lng: Number((c.lng + 0.0009).toFixed(4)),
            }))
          }
        />

        <View style={styles.card}>
          <View style={styles.badge}>
            <CheckCircle2 size={14} color={colors.success} />
            <AppText variant="statusBadge" color={colors.success}>
              Serviceable Zone · City Centre, Gwalior
            </AppText>
          </View>
          <AppText variant="sectionHeading">42 Patel Nagar, City Centre</AppText>
          <AppText variant="body" color={colors.secondaryText}>
            Gwalior, Madhya Pradesh 474011 · India
          </AppText>
          <AppText variant="supporting" color={colors.mutedText}>
            Coordinates: {coords.lat}° N, {coords.lng}° E
          </AppText>
        </View>

        {step === 'pin' ? (
          <AppButton label="Confirm Pin Location" onPress={() => setStep('confirm')} />
        ) : (
          <View style={{ gap: spacing.sm }}>
            <AppButton
              label="Save as New Address"
              onPress={() => navigation.navigate('AddressForm', { mode: 'add' })}
            />
            <AppButton
              variant="secondary"
              label="Deliver Here Now"
              onPress={() => {
                showToast('success', 'Delivery location confirmed!');
                navigation.navigate('MainTabs');
              }}
            />
          </View>
        )}
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, gap: spacing.md },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: 6,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.successBackground,
    paddingHorizontal: spacing.xs + 2,
    paddingVertical: 4,
    borderRadius: radius.pill,
    alignSelf: 'flex-start',
  },
});
