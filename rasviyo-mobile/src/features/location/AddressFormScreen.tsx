import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppButton } from '@/components/buttons/AppButton';
import { AppText } from '@/components/common/AppText';
import { FilterChip } from '@/components/common/FilterChip';
import { AppInput } from '@/components/inputs/AppInput';
import { AppHeader } from '@/components/layout/AppHeader';
import { AppScreen } from '@/components/layout/AppScreen';
import type { RootStackParamList } from '@/navigation/types';
import { useAppStore } from '@/store/useAppStore';
import { useLocationStore } from '@/store/useLocationStore';
import { colors, spacing } from '@/theme';
import { addressSchema } from '@/validation/schemas';

type Props = NativeStackScreenProps<RootStackParamList, 'AddressForm'>;

/**
 * R035 Add New Address & R036 Edit Address
 */
export function AddressFormScreen({ navigation, route }: Props) {
  const isEdit = route.params?.mode === 'edit';
  const addresses = useLocationStore((s) => s.addresses);
  const addAddress = useLocationStore((s) => s.addAddress);
  const updateAddress = useLocationStore((s) => s.updateAddress);
  const showToast = useAppStore((s) => s.showToast);

  const existing = isEdit ? addresses.find((a) => a.id === route.params?.addressId) : undefined;

  const [label, setLabel] = useState<'Home' | 'Work' | 'Other'>(existing?.label ?? 'Home');
  const [line1, setLine1] = useState(existing?.line1 ?? '');
  const [landmark, setLandmark] = useState(existing?.landmark ?? '');
  const [locality, setLocality] = useState(existing?.locality ?? 'City Centre');
  const [city, setCity] = useState(existing?.city ?? 'Gwalior');
  const [district, setDistrict] = useState(existing?.district ?? 'Gwalior');
  const [state, setState] = useState(existing?.state ?? 'Madhya Pradesh');
  const [pinCode, setPinCode] = useState(existing?.pinCode ?? '474011');
  const [instructions, setInstructions] = useState(existing?.instructions ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const handleSave = () => {
    const parsed = addressSchema.safeParse({
      label,
      line1,
      landmark,
      locality,
      city,
      district,
      state,
      pinCode,
      instructions,
    });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      parsed.error.issues.forEach((i) => {
        if (i.path[0]) next[String(i.path[0])] = i.message;
      });
      setErrors(next);
      return;
    }
    setErrors({});
    const serviceable = !parsed.data.pinCode.startsWith('477');
    if (isEdit && existing) {
      updateAddress(existing.id, { ...parsed.data, serviceable });
    } else {
      addAddress({
        ...parsed.data,
        country: 'India',
        zoneId: serviceable ? 'zone_gwl_cc' : 'zone_oos',
        serviceable,
      });
    }
    showToast('success', 'Address saved successfully.');
    navigation.goBack();
  };

  return (
    <AppScreen scroll keyboardAware backgroundColor={colors.appBackground}>
      <AppHeader
        title={isEdit ? 'Edit Address' : 'Add New Address'}
        onBack={() => navigation.goBack()}
      />
      <View style={styles.content}>
        <AppText variant="inputLabel">Save Address As</AppText>
        <View style={styles.chips}>
          {(['Home', 'Work', 'Other'] as const).map((item) => (
            <FilterChip
              key={item}
              label={item}
              active={label === item}
              onPress={() => setLabel(item)}
            />
          ))}
        </View>

        <AppInput
          label="Flat / House No. / Street"
          value={line1}
          onChangeText={setLine1}
          placeholder="42 Patel Nagar, City Centre"
          error={errors.line1}
        />
        <AppInput
          label="Landmark (Optional)"
          value={landmark}
          onChangeText={setLandmark}
          placeholder="Near DB Mall"
        />
        <AppInput
          label="Locality / Area"
          value={locality}
          onChangeText={setLocality}
          placeholder="City Centre"
          error={errors.locality}
        />
        <View style={styles.twoCol}>
          <View style={{ flex: 1 }}>
            <AppInput label="City" value={city} onChangeText={setCity} error={errors.city} />
          </View>
          <View style={{ flex: 1 }}>
            <AppInput
              label="PIN Code"
              value={pinCode}
              onChangeText={setPinCode}
              keyboardType="number-pad"
              maxLength={6}
              error={errors.pinCode}
            />
          </View>
        </View>
        <View style={styles.twoCol}>
          <View style={{ flex: 1 }}>
            <AppInput label="District" value={district} onChangeText={setDistrict} />
          </View>
          <View style={{ flex: 1 }}>
            <AppInput label="State" value={state} onChangeText={setState} />
          </View>
        </View>
        <AppInput
          label="Delivery Instructions (Optional)"
          value={instructions}
          onChangeText={setInstructions}
          placeholder="Ring bell once or leave with gate security"
        />

        <AppButton label={isEdit ? 'Update Address' : 'Save Address'} onPress={handleSave} />
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, gap: spacing.sm + 2 },
  chips: { flexDirection: 'row', gap: spacing.xs },
  twoCol: { flexDirection: 'row', gap: spacing.sm },
});
