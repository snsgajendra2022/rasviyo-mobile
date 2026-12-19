import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { HelpCircle, KeyRound, Phone, Store } from 'lucide-react-native';
import React, { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { AppButton } from '@/components/buttons/AppButton';
import { DeliveryPartnerCard } from '@/components/cards/DeliveryPartnerCard';
import { AppText } from '@/components/common/AppText';
import { OrderStatusBadge } from '@/components/common/OrderStatusBadge';
import { OrderTimeline } from '@/components/common/OrderTimeline';
import { BottomSheet } from '@/components/feedback/BottomSheet';
import { AppHeader } from '@/components/layout/AppHeader';
import { AppScreen } from '@/components/layout/AppScreen';
import { MapView } from '@/components/maps/MapView';
import type { RootStackParamList } from '@/navigation/types';
import { useAppStore } from '@/store/useAppStore';
import { colors, radius, spacing } from '@/theme';
import { formatINR } from '@/utils/currency';

type Props = NativeStackScreenProps<RootStackParamList, 'OrderTracking'>;

/**
 * R154–R170 Active Order, All Delivery Statuses, Live Map, Rider Details, Contact Sheets, Delivery OTP, Delayed/Failed/Cancelled
 */
export function OrderTrackingScreen({ navigation, route }: Props) {
  const orders = useAppStore((s) => s.orders);
  const cancelOrder = useAppStore((s) => s.cancelOrder);
  const openConfirm = useAppStore((s) => s.openConfirm);
  const showToast = useAppStore((s) => s.showToast);

  const order = orders.find((o) => o.id === route.params.orderId) ?? orders[0];
  const displayStatus = route.params.previewStatus ?? order.status;
  const [contactSheet, setContactSheet] = useState<'rider' | 'restaurant' | null>(
    route.params.contactSheet ?? null
  );

  const statusHeadline: Record<string, string> = {
    SUBMITTED: 'Waiting for restaurant confirmation',
    ACCEPTED: 'Restaurant accepted your order',
    PREPARING: 'Chef is freshly preparing your food',
    READY_FOR_PICKUP: 'Order packed & ready for pickup',
    RIDER_ASSIGNED: 'Delivery partner assigned',
    PICKED_UP: 'Food picked up from restaurant',
    OUT_FOR_DELIVERY: `Arriving in ~${order.etaMinutes} mins`,
    DELIVERED: 'Order delivered! Enjoy your meal',
    DELAYED: 'Slight delay due to local traffic (+10 mins)',
    DELIVERY_FAILED: 'Delivery attempt unsuccessful',
    CANCELLED: 'Order cancelled & refund tracked',
  };

  return (
    <AppScreen scroll backgroundColor={colors.appBackground}>
      <AppHeader
        title="Track Order"
        subtitle={`${order.publicRef} · ${order.platformName}`}
        onBack={() => navigation.goBack()}
        rightSlot={
          <AppButton
            size="sm"
            fullWidth={false}
            variant="outline"
            label="Help"
            leftIcon={<HelpCircle size={14} color={colors.primaryText} />}
            onPress={() => navigation.navigate('CreateSupportTicket', { orderId: order.id })}
          />
        }
      />

      <View style={styles.content}>
        {/* Status Banner */}
        <View style={styles.statusCard}>
          <OrderStatusBadge status={displayStatus} />
          <AppText variant="screenTitle" style={{ marginTop: 6 }}>
            {statusHeadline[displayStatus] ?? 'Live Order Update'}
          </AppText>
          <AppText variant="supporting" color={colors.secondaryText}>
            {order.restaurantName} → {order.deliveryAddress}
          </AppText>
        </View>

        {/* Live Tracking Map (R162) */}
        <MapView
          mode="tracking"
          height={route.params.expandMap ? 270 : 195}
          restaurantLabel={order.restaurantName}
          customerLabel="Your Doorstep"
          riderLabel={order.rider?.name}
          liveCoordinatesAvailable={Boolean(order.rider?.liveCoordinatesAvailable)}
          isSimulated={order.rider?.isSimulated ?? true}
        />

        {/* Delivery Verification OTP (R166) */}
        <View style={styles.otpCard}>
          <View style={styles.otpIcon}>
            <KeyRound size={20} color={colors.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <AppText variant="supporting" color={colors.secondaryText}>
              Delivery Verification Code (Share at handoff)
            </AppText>
            <AppText variant="largeHeading" color={colors.primary} style={{ letterSpacing: 4 }}>
              {order.verificationCode}
            </AppText>
          </View>
        </View>

        {/* Delivery Partner Card (R163–R164) */}
        {order.rider ? (
          <DeliveryPartnerCard
            name={order.rider.name}
            rating={order.rider.rating}
            vehicleLabel={order.rider.vehicleLabel}
            onCall={() => setContactSheet('rider')}
            onMessage={() => setContactSheet('rider')}
          />
        ) : null}

        {/* Order Progress Timeline */}
        <View style={styles.card}>
          <AppText variant="sectionHeading">Order Progress</AppText>
          <OrderTimeline steps={order.timeline} />
        </View>

        {/* Order Details & Quick Actions */}
        <View style={styles.card}>
          <AppText variant="sectionHeading">Order Summary ({formatINR(order.finalPayablePaise)})</AppText>
          {order.items.map((i) => (
            <AppText key={i.lineId} variant="body" color={colors.secondaryText}>
              • {i.quantity}× {i.name} ({formatINR(i.lineTotalPaise)})
            </AppText>
          ))}
          {order.deliveryInstructions ? (
            <AppText variant="supporting" color={colors.mutedText}>
              Instructions: {order.deliveryInstructions}
            </AppText>
          ) : null}

          <View style={styles.actionRow}>
            <View style={{ flex: 1 }}>
              <AppButton
                size="md"
                variant="outline"
                label="Contact Restaurant"
                leftIcon={<Store size={15} color={colors.primaryText} />}
                onPress={() => setContactSheet('restaurant')}
              />
            </View>
            {displayStatus === 'DELIVERED' ? (
              <View style={{ flex: 1 }}>
                <AppButton
                  size="md"
                  label="Rate Order"
                  onPress={() => navigation.navigate('RateOrder', { orderId: order.id })}
                />
              </View>
            ) : displayStatus !== 'CANCELLED' ? (
              <View style={{ flex: 1 }}>
                <AppButton
                  size="md"
                  variant="secondary"
                  label="Cancel Order"
                  onPress={() =>
                    openConfirm({
                      title: 'Cancel this order?',
                      message: 'If the restaurant has not started cooking, you receive a 100% automatic refund.',
                      confirmLabel: 'Cancel Order',
                      destructive: true,
                      onConfirm: () => {
                        cancelOrder(order.id);
                        showToast('info', 'Order cancelled. Refund status updated.');
                      },
                    })
                  }
                />
              </View>
            ) : null}
          </View>
        </View>
      </View>

      {/* Contact Sheet (R164 & R165) */}
      <BottomSheet
        visible={Boolean(contactSheet)}
        title={contactSheet === 'rider' ? 'Contact Delivery Partner' : 'Contact Restaurant'}
        onClose={() => setContactSheet(null)}
      >
        <View style={{ gap: spacing.md }}>
          <AppText variant="body" color={colors.secondaryText}>
            {contactSheet === 'rider'
              ? `${order.rider?.name ?? 'Delivery Partner'} · Masked privacy call via Rasviyo`
              : `${order.restaurantName} · ${order.restaurantAddress}`}
          </AppText>
          <AppButton
            label={contactSheet === 'rider' ? `Call ${order.rider?.phone ?? '+91-98260-44210'}` : `Call ${order.restaurantPhone}`}
            leftIcon={<Phone size={16} color={colors.white} />}
            onPress={() => {
              const tel = contactSheet === 'rider' ? order.rider?.phone : order.restaurantPhone;
              if (tel) Linking.openURL(`tel:${tel}`).catch(() => {});
              showToast('info', 'Dialer opened.');
              setContactSheet(null);
            }}
          />
          <AppButton
            variant="outline"
            label="Message Support Instead"
            onPress={() => {
              setContactSheet(null);
              navigation.navigate('CreateSupportTicket', { orderId: order.id });
            }}
          />
        </View>
      </BottomSheet>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, gap: spacing.md },
  statusCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: 4,
  },
  otpCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.warmBackground,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: '#FFE0CC',
    padding: spacing.md,
  },
  otpIcon: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.sm,
  },
  actionRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs },
});
