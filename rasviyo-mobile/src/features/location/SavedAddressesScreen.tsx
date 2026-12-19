import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Globe, Plus, Search } from 'lucide-react-native';
import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppButton } from '@/components/buttons/AppButton';
import { AddressCard } from '@/components/cards/AddressCard';
import { FilterChip } from '@/components/common/FilterChip';
import { EmptyState } from '@/components/feedback/EmptyState';
import { AppHeader } from '@/components/layout/AppHeader';
import { AppScreen } from '@/components/layout/AppScreen';
import type { RootStackParamList } from '@/navigation/types';
import { useAppStore } from '@/store/useAppStore';
import { useLocationStore } from '@/store/useLocationStore';
import { colors, spacing } from '@/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'SavedAddresses'>;

/**
 * R034 Saved Addresses, R037 Delete Confirm, R038 Home, R039 Work, R040 Other, R042 Change Delivery Address
 */
export function SavedAddressesScreen({ navigation, route }: Props) {
  const [filter, setFilter] = useState<'ALL' | 'Home' | 'Work' | 'Other'>(
    route.params?.filter ?? 'ALL'
  );
  const addresses = useLocationStore((s) => s.addresses);
  const selectedAddressId = useLocationStore((s) => s.selectedAddressId);
  const selectAddress = useLocationStore((s) => s.selectAddress);
  const deleteAddress = useLocationStore((s) => s.deleteAddress);
  const openConfirm = useAppStore((s) => s.openConfirm);
  const showToast = useAppStore((s) => s.showToast);

  useEffect(() => {
    if (route.params?.confirmDeleteId) {
      const target = addresses.find((a) => a.id === route.params?.confirmDeleteId);
      if (target) {
        openConfirm({
          title: `Delete ${target.label} address?`,
          message: `${target.line1}, ${target.city} will be permanently removed from your saved addresses.`,
          confirmLabel: 'Delete',
          destructive: true,
          onConfirm: () => {
            deleteAddress(target.id);
            showToast('info', 'Address removed.');
          },
        });
      }
    }
  }, [addresses, deleteAddress, openConfirm, route.params?.confirmDeleteId, showToast]);

  const visible = useMemo(
    () => (filter === 'ALL' ? addresses : addresses.filter((a) => a.label === filter)),
    [addresses, filter]
  );

  return (
    <AppScreen
      scroll
      backgroundColor={colors.appBackground}
      stickyFooter={
        <View style={styles.footer}>
          <AppButton
            label="Add New Address"
            leftIcon={<Plus size={18} color={colors.white} />}
            onPress={() => navigation.navigate('AddressForm', { mode: 'add' })}
          />
        </View>
      }
    >
      <AppHeader
        title={route.params?.pickerMode ? 'Change Delivery Address' : 'Saved Addresses'}
        onBack={() => navigation.goBack()}
      />

      <View style={styles.content}>
        <View style={styles.quickRow}>
          <View style={{ flex: 1 }}>
            <AppButton
              size="md"
              variant="secondary"
              label="Search Area"
              leftIcon={<Search size={16} color={colors.primary} />}
              onPress={() => navigation.navigate('AddressSearch')}
            />
          </View>
          <View style={{ flex: 1 }}>
            <AppButton
              size="md"
              variant="outline"
              label="Switch City / PIN"
              leftIcon={<Globe size={16} color={colors.primaryText} />}
              onPress={() => navigation.navigate('GeoSelector', { level: 'city' })}
            />
          </View>
        </View>

        <View style={styles.chips}>
          {(['ALL', 'Home', 'Work', 'Other'] as const).map((tab) => (
            <FilterChip
              key={tab}
              label={tab === 'ALL' ? 'All Addresses' : tab}
              active={filter === tab}
              onPress={() => setFilter(tab)}
            />
          ))}
        </View>

        {visible.length === 0 ? (
          <EmptyState
            title={`No ${filter} addresses saved`}
            description="Save your frequently used delivery addresses for one-tap checkout."
            actionLabel="Add Address"
            onAction={() => navigation.navigate('AddressForm', { mode: 'add' })}
          />
        ) : (
          visible.map((addr) => (
            <AddressCard
              key={addr.id}
              address={addr}
              selected={addr.id === selectedAddressId}
              onSelect={() => {
                selectAddress(addr.id);
                if (!addr.serviceable) {
                  showToast('warning', 'Your delivery address is not serviceable.');
                } else {
                  showToast('success', `Delivering to ${addr.label} (${addr.locality})`);
                  if (route.params?.pickerMode) navigation.goBack();
                }
              }}
              onEdit={() => navigation.navigate('AddressForm', { mode: 'edit', addressId: addr.id })}
              onDelete={() =>
                openConfirm({
                  title: `Delete ${addr.label} address?`,
                  message: `Remove "${addr.line1}" from your saved delivery addresses?`,
                  confirmLabel: 'Delete',
                  destructive: true,
                  onConfirm: () => {
                    deleteAddress(addr.id);
                    showToast('info', 'Address deleted.');
                  },
                })
              }
            />
          ))
        )}
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, gap: spacing.sm },
  quickRow: { flexDirection: 'row', gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginVertical: spacing.xxs },
  footer: {
    padding: spacing.md,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
});
