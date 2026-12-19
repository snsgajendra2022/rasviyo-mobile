import { MessageSquare, Phone, ShieldCheck, Star } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { AppIconButton } from '@/components/buttons/AppIconButton';
import { AppText } from '@/components/common/AppText';
import { Avatar } from '@/components/common/Avatar';
import { colors, radius, spacing } from '@/theme';

export interface DeliveryPartnerCardProps {
  name: string;
  rating: number;
  vehicleLabel: string;
  onCall: () => void;
  onMessage: () => void;
}

export function DeliveryPartnerCard({
  name,
  rating,
  vehicleLabel,
  onCall,
  onMessage,
}: DeliveryPartnerCardProps) {
  return (
    <View style={styles.card}>
      <Avatar name={name} size={46} />
      <View style={styles.body}>
        <View style={styles.nameRow}>
          <AppText variant="foodItemName">{name}</AppText>
          <View style={styles.rating}>
            <Star size={11} color={colors.starRating} fill={colors.starRating} />
            <AppText variant="statusBadge">{rating.toFixed(1)}</AppText>
          </View>
        </View>
        <View style={styles.subRow}>
          <ShieldCheck size={13} color={colors.success} />
          <AppText variant="supporting" color={colors.secondaryText} numberOfLines={1}>
            {vehicleLabel}
          </AppText>
        </View>
      </View>
      <View style={styles.actions}>
        <AppIconButton
          icon={<MessageSquare size={18} color={colors.primary} />}
          accessibilityLabel="Message delivery partner"
          onPress={onMessage}
          variant="subtle"
        />
        <AppIconButton
          icon={<Phone size={18} color={colors.white} />}
          accessibilityLabel="Call delivery partner"
          onPress={onCall}
          variant="primary"
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.sm + 2,
    gap: spacing.sm,
  },
  body: { flex: 1, gap: 3 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  rating: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: colors.warningBackground,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: radius.sm,
  },
  subRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  actions: { flexDirection: 'row', gap: spacing.xs },
});
