import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import * as Location from 'expo-location';
import { AlertTriangle, MapPin, MapPinOff, Navigation } from 'lucide-react-native';
import React, { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { AppButton } from '@/components/buttons/AppButton';
import { AppText } from '@/components/common/AppText';
import { AppHeader } from '@/components/layout/AppHeader';
import { AppScreen } from '@/components/layout/AppScreen';
import { rasviyoConnectService } from '@/integrations/rasviyo-connect/rasviyoConnectService';
import type { RootStackParamList } from '@/navigation/types';
import { useAppStore } from '@/store/useAppStore';
import { useLocationStore } from '@/store/useLocationStore';
import { colors, spacing } from '@/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'LocationSetup'>;

/**
 * R021 Permission Intro, R022 Detect Location, R023 Loading, R024 Denied, R041 Unserviceable
 */
export function LocationSetupScreen({ navigation, route }: Props) {
  const [step, setStep] = useState<'intro' | 'detect' | 'loading' | 'denied' | 'unserviceable'>(
    route.params?.step ?? 'intro'
  );
  const setGeoHierarchy = useLocationStore((s) => s.setGeoHierarchy);
  const setPermissionStatus = useLocationStore((s) => s.setPermissionStatus);
  const showToast = useAppStore((s) => s.showToast);

  const handleDetectLocation = async () => {
    setStep('loading');
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setPermissionStatus('denied');
        setStep('denied');
        return;
      }
      setPermissionStatus('granted');
      const coords = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }).catch(
        () => ({ coords: { latitude: 26.2124, longitude: 78.1772 } })
      );
      const geo = await rasviyoConnectService.resolveLocation({
        lat: coords.coords.latitude,
        lng: coords.coords.longitude,
        pinCode: '474011',
      });
      setGeoHierarchy(geo);
      if (!geo.serviceable) {
        setStep('unserviceable');
        return;
      }
      showToast('success', `Location set to ${geo.locality?.name || geo.city.name}, ${geo.city.name}`);
      navigation.replace('MainTabs');
    } catch {
      setStep('denied');
    }
  };

  return (
    <AppScreen backgroundColor={colors.surface}>
      <AppHeader title="Delivery Location" onBack={() => navigation.goBack()} bordered={false} />
      <View style={styles.body}>
        {step === 'loading' ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={colors.primary} />
            <AppText variant="sectionHeading" align="center">
              Detecting your delivery zone...
            </AppText>
            <AppText variant="body" color={colors.secondaryText} align="center">
              Resolving Country → State → District → City → Locality & serviceable kitchens.
            </AppText>
          </View>
        ) : step === 'denied' ? (
          <View style={styles.center}>
            <View style={[styles.circle, { backgroundColor: colors.warningBackground }]}>
              <MapPinOff size={40} color={colors.warning} />
            </View>
            <AppText variant="largeHeading" align="center">
              Location permission denied
            </AppText>
            <AppText variant="body" color={colors.secondaryText} align="center">
              No problem — you can pick your city, locality, or 6-digit PIN code manually.
            </AppText>
          </View>
        ) : step === 'unserviceable' ? (
          <View style={styles.center}>
            <View style={[styles.circle, { backgroundColor: colors.errorBackground }]}>
              <AlertTriangle size={40} color={colors.error} />
            </View>
            <AppText variant="largeHeading" align="center">
              Area not serviceable yet
            </AppText>
            <AppText variant="body" color={colors.secondaryText} align="center">
              Your delivery address is outside our active delivery zones. Switch city/PIN or browse Pickup restaurants.
            </AppText>
          </View>
        ) : (
          <View style={styles.center}>
            <View style={[styles.circle, { backgroundColor: colors.primaryLight }]}>
              <MapPin size={42} color={colors.primary} />
            </View>
            <AppText variant="largeHeading" align="center">
              Where should we deliver?
            </AppText>
            <AppText variant="body" color={colors.secondaryText} align="center">
              Allow location access so Rasviyo can find serviceable restaurants, live ETA, and local platform offers near you.
            </AppText>
          </View>
        )}

        <View style={styles.actions}>
          <AppButton
            label={step === 'denied' ? 'Retry Location Detection' : 'Detect Current Location'}
            leftIcon={<Navigation size={18} color={colors.white} />}
            onPress={handleDetectLocation}
          />
          <AppButton
            variant="secondary"
            label="Select Country / State / City / PIN"
            onPress={() => navigation.navigate('GeoSelector', { level: 'city' })}
          />
          <AppButton
            variant="outline"
            label="Choose from Saved Addresses"
            onPress={() => navigation.navigate('SavedAddresses', { pickerMode: true })}
          />
        </View>
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  body: {
    flex: 1,
    padding: spacing.lg,
    justifyContent: 'space-between',
    paddingBottom: spacing.xl,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.sm,
  },
  circle: {
    width: 96,
    height: 96,
    borderRadius: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  actions: { gap: spacing.sm },
});
