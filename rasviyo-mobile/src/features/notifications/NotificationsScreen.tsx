import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Bell, CheckCircle2 } from 'lucide-react-native';
import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppButton } from '@/components/buttons/AppButton';
import { AppText } from '@/components/common/AppText';
import { BottomSheet } from '@/components/feedback/BottomSheet';
import { EmptyState } from '@/components/feedback/EmptyState';
import { AppHeader } from '@/components/layout/AppHeader';
import { AppScreen } from '@/components/layout/AppScreen';
import type { RootStackParamList } from '@/navigation/types';
import { useAppStore } from '@/store/useAppStore';
import { colors, radius, spacing } from '@/theme';
import type { AppNotification } from '@/types/domain';

type Props = NativeStackScreenProps<RootStackParamList, 'Notifications'>;

/**
 * R185 Notification List & R186 Notification Details
 */
export function NotificationsScreen({ navigation, route }: Props) {
  const notifications = useAppStore((s) => s.notifications);
  const markNotificationRead = useAppStore((s) => s.markNotificationRead);
  const [selected, setSelected] = useState<AppNotification | null>(
    route.params?.selectedId
      ? (notifications.find((n) => n.id === route.params?.selectedId) ?? null)
      : null
  );

  return (
    <AppScreen scroll backgroundColor={colors.appBackground}>
      <AppHeader title="Notifications" onBack={() => navigation.goBack()} />

      <View style={styles.content}>
        {notifications.length === 0 ? (
          <EmptyState
            icon={<Bell size={30} color={colors.primary} />}
            title="You’re all caught up"
            description="Order status updates, refund confirmations, and curated offers appear here."
          />
        ) : (
          notifications.map((item) => (
            <Pressable
              key={item.id}
              onPress={() => {
                markNotificationRead(item.id);
                setSelected(item);
              }}
              style={[styles.card, !item.read && styles.unread]}
            >
              <View style={styles.iconWrap}>
                <Bell size={18} color={item.read ? colors.secondaryText : colors.primary} />
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <View style={styles.rowBetween}>
                  <AppText variant="foodItemName" style={{ flex: 1 }}>
                    {item.title}
                  </AppText>
                  {!item.read ? <View style={styles.dot} /> : null}
                </View>
                <AppText variant="body" color={colors.secondaryText} numberOfLines={2}>
                  {item.body}
                </AppText>
                <AppText variant="supporting" color={colors.mutedText}>
                  {item.category} · {item.createdAt}
                </AppText>
              </View>
            </Pressable>
          ))
        )}
      </View>

      <BottomSheet
        visible={Boolean(selected)}
        title="Notification Details"
        onClose={() => setSelected(null)}
      >
        {selected ? (
          <View style={{ gap: spacing.md }}>
            <View style={styles.detailHead}>
              <CheckCircle2 size={18} color={colors.primary} />
              <AppText variant="statusBadge" color={colors.primary}>
                {selected.category} · {selected.createdAt}
              </AppText>
            </View>
            <AppText variant="sectionHeading">{selected.title}</AppText>
            <AppText variant="body" color={colors.secondaryText}>
              {selected.body}
            </AppText>
            {selected.targetOrderId ? (
              <AppButton
                label="View Order"
                onPress={() => {
                  const id = selected.targetOrderId!;
                  setSelected(null);
                  navigation.navigate('OrderTracking', { orderId: id });
                }}
              />
            ) : null}
          </View>
        ) : null}
      </BottomSheet>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, gap: spacing.sm },
  card: {
    flexDirection: 'row',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
  unread: {
    backgroundColor: colors.warmBackground,
    borderColor: '#FFE0CC',
  },
  iconWrap: {
    width: 38,
    height: 38,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceSecondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowBetween: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary },
  detailHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});
