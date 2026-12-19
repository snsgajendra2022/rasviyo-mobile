import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Calendar, Clock, MapPin } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppButton } from '@/components/buttons/AppButton';
import { AppText } from '@/components/common/AppText';
import { BillBreakdown } from '@/components/common/BillBreakdown';
import { FilterChip } from '@/components/common/FilterChip';
import { BottomSheet } from '@/components/feedback/BottomSheet';
import { AppHeader } from '@/components/layout/AppHeader';
import { AppScreen } from '@/components/layout/AppScreen';
import { SegmentedTabs } from '@/components/layout/SegmentedTabs';
import type { RootStackParamList } from '@/navigation/types';
import { useAppStore } from '@/store/useAppStore';
import { useCartStore } from '@/store/useCartStore';
import { useLocationStore } from '@/store/useLocationStore';
import { colors, radius, spacing } from '@/theme';
import { formatINR } from '@/utils/currency';

type Props = NativeStackScreenProps<RootStackParamList, 'Checkout'>;

const DATES = ['Today (19 Dec)', 'Tomorrow (20 Dec)', 'Mon (21 Dec)'];
const TIME_SLOTS = ['Now (20–28 min)', '05:00 PM – 05:30 PM', '07:30 PM – 08:00 PM', '08:30 PM – 09:00 PM'];

/**
 * R134–R142 Checkout, Delivery/Pickup, Schedule Date & Time Slot, Confirm Address, Review Order, Price/Availability Revalidation
 */
export function CheckoutScreen({ navigation, route }: Props) {
  const fulfillmentMode = useCartStore((s) => s.fulfillmentMode);
  const setFulfillmentMode = useCartStore((s) => s.setFulfillmentMode);
  const items = useCartStore((s) => s.items);
  const restaurantName = useCartStore((s) => s.restaurantName);
  const coupon = useCartStore((s) => s.coupon);
  const scheduledDate = useCartStore((s) => s.scheduledDate);
  const scheduledSlot = useCartStore((s) => s.scheduledSlot);
  const setSchedule = useCartStore((s) => s.setSchedule);
  const getBillBreakdown = useCartStore((s) => s.getBillBreakdown);

  const selectedAddress = useLocationStore((s) => s.getSelectedAddress)();
  const openConfirm = useAppStore((s) => s.openConfirm);
  const showToast = useAppStore((s) => s.showToast);

  const [scheduleOpen, setScheduleOpen] = useState(Boolean(route.params?.openSchedule));
  const [dateChoice, setDateChoice] = useState(scheduledDate ?? DATES[0]);
  const [slotChoice, setSlotChoice] = useState(scheduledSlot ?? TIME_SLOTS[0]);

  const bill = getBillBreakdown();

  useEffect(() => {
    if (route.params?.dialog === 'priceChanged') {
      openConfirm({
        title: 'Food item price has changed',
        message: 'The restaurant updated item pricing by ₹10 during live quote verification. Review updated total before paying.',
        confirmLabel: 'Accept Updated Total',
        onConfirm: () => showToast('info', 'Updated quotation accepted.'),
      });
    } else if (route.params?.dialog === 'availabilityChanged') {
      openConfirm({
        title: 'Item availability changed',
        message: 'One add-on just went out of stock at the kitchen. Remove unavailable add-on and continue?',
        confirmLabel: 'Update & Continue',
        onConfirm: () => showToast('info', 'Cart adjusted to available items.'),
      });
    }
  }, [openConfirm, route.params?.dialog, showToast]);

  const handleProceedToPayment = () => {
    if (fulfillmentMode === 'DELIVERY' && !selectedAddress.serviceable) {
      showToast('error', 'Your delivery address is not serviceable. Switch address or choose Pickup.');
      return;
    }
    navigation.navigate('Payment', { method: 'UPI' });
  };

  return (
    <AppScreen
      scroll
      backgroundColor={colors.appBackground}
      stickyFooter={
        <View style={styles.footer}>
          <View>
            <AppText variant="supporting" color={colors.secondaryText}>
              Total Payable
            </AppText>
            <AppText variant="price" color={colors.primary}>
              {formatINR(bill.finalPayablePaise)}
            </AppText>
          </View>
          <View style={{ flex: 1 }}>
            <AppButton label="Continue to Payment" onPress={handleProceedToPayment} />
          </View>
        </View>
      }
    >
      <AppHeader
        title="Checkout & Review"
        subtitle={restaurantName ?? 'Rasviyo Order'}
        onBack={() => navigation.goBack()}
      />

      <View style={styles.content}>
        {/* Fulfillment Mode (R135) */}
        <View style={styles.card}>
          <AppText variant="sectionHeading">Fulfillment Method</AppText>
          <SegmentedTabs
            value={fulfillmentMode}
            onChange={setFulfillmentMode}
            items={[
              { key: 'DELIVERY', label: 'Doorstep Delivery' },
              { key: 'PICKUP', label: 'Self Pickup (₹0 Fee)' },
            ]}
          />
        </View>

        {/* Confirm Address (R139) */}
        {fulfillmentMode === 'DELIVERY' ? (
          <View style={styles.card}>
            <View style={styles.rowBetween}>
              <AppText variant="sectionHeading">Delivery Address</AppText>
              <Pressable onPress={() => navigation.navigate('SavedAddresses', { pickerMode: true })}>
                <AppText variant="secondaryButton" color={colors.primary}>
                  Change
                </AppText>
              </Pressable>
            </View>
            <View style={styles.addrRow}>
              <MapPin size={18} color={selectedAddress.serviceable ? colors.primary : colors.error} />
              <View style={{ flex: 1 }}>
                <AppText variant="foodItemName">
                  {selectedAddress.label} · {selectedAddress.locality}
                </AppText>
                <AppText variant="body" color={colors.secondaryText}>
                  {selectedAddress.line1}, {selectedAddress.city} - {selectedAddress.pinCode}
                </AppText>
                {!selectedAddress.serviceable ? (
                  <AppText variant="supporting" color={colors.error}>
                    Outside active delivery zone — switch address or choose Pickup.
                  </AppText>
                ) : null}
              </View>
            </View>
          </View>
        ) : null}

        {/* Schedule Order (R136–R138) */}
        <Pressable style={styles.card} onPress={() => setScheduleOpen(true)}>
          <View style={styles.rowBetween}>
            <View style={styles.schedRow}>
              <Clock size={18} color={colors.primary} />
              <View>
                <AppText variant="foodItemName">Delivery Schedule</AppText>
                <AppText variant="supporting" color={colors.secondaryText}>
                  {scheduledSlot ? `${scheduledDate} · ${scheduledSlot}` : 'Standard Express (20–28 mins)'}
                </AppText>
              </View>
            </View>
            <AppText variant="secondaryButton" color={colors.primary}>
              Schedule
            </AppText>
          </View>
        </Pressable>

        {/* Review Items (R140) */}
        <View style={styles.card}>
          <AppText variant="sectionHeading">Order Summary ({items.length} line items)</AppText>
          {items.map((line) => (
            <View key={line.lineId} style={styles.rowBetween}>
              <AppText variant="body" style={{ flex: 1 }}>
                {line.quantity}× {line.name}
              </AppText>
              <AppText variant="bodyMedium">{formatINR(line.lineTotalPaise)}</AppText>
            </View>
          ))}
        </View>

        <BillBreakdown bill={bill} couponCode={coupon?.code} />
      </View>

      {/* Schedule Date & Slot Bottom Sheet */}
      <BottomSheet
        visible={scheduleOpen}
        title="Schedule Your Order"
        onClose={() => setScheduleOpen(false)}
      >
        <View style={{ gap: spacing.md }}>
          <View style={{ gap: spacing.xs }}>
            <View style={styles.schedRow}>
              <Calendar size={16} color={colors.primary} />
              <AppText variant="foodItemName">Select Date</AppText>
            </View>
            <View style={styles.wrapChips}>
              {DATES.map((d) => (
                <FilterChip key={d} label={d} active={dateChoice === d} onPress={() => setDateChoice(d)} />
              ))}
            </View>
          </View>

          <View style={{ gap: spacing.xs }}>
            <View style={styles.schedRow}>
              <Clock size={16} color={colors.primary} />
              <AppText variant="foodItemName">Select Time Slot</AppText>
            </View>
            <View style={styles.wrapChips}>
              {TIME_SLOTS.map((slot) => (
                <FilterChip
                  key={slot}
                  label={slot}
                  active={slotChoice === slot}
                  onPress={() => setSlotChoice(slot)}
                />
              ))}
            </View>
          </View>

          <AppButton
            label="Confirm Time Slot"
            onPress={() => {
              setSchedule(dateChoice, slotChoice);
              setScheduleOpen(false);
              showToast('success', `Scheduled for ${dateChoice}, ${slotChoice}`);
            }}
          />
        </View>
      </BottomSheet>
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
    gap: spacing.sm,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  addrRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  schedRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  wrapChips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
});
