import { Briefcase, CheckCircle2, Home, MapPin, Pencil, Trash2 } from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/common/AppText';
import { colors, radius, spacing } from '@/theme';
import type { SavedAddress } from '@/types/domain';

export interface AddressCardProps {
  address: SavedAddress;
  selected?: boolean;
  onSelect: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
}

export function AddressCard({
  address,
  selected = false,
  onSelect,
  onEdit,
  onDelete,
}: AddressCardProps) {
  const Icon = address.label === 'Home' ? Home : address.label === 'Work' ? Briefcase : MapPin;

  return (
    <Pressable onPress={onSelect} style={[styles.card, selected && styles.selected]}>
      <View style={styles.iconBox}>
        <Icon size={18} color={selected ? colors.primary : colors.secondaryText} />
      </View>
      <View style={styles.body}>
        <View style={styles.topRow}>
          <AppText variant="foodItemName">{address.label}</AppText>
          {selected ? <CheckCircle2 size={16} color={colors.primary} /> : null}
          {!address.serviceable ? (
            <View style={styles.oosBadge}>
              <AppText variant="statusBadge" color={colors.error}>
                Not Serviceable
              </AppText>
            </View>
          ) : null}
        </View>
        <AppText variant="body" color={colors.secondaryText}>
          {address.line1}
          {address.landmark ? `, ${address.landmark}` : ''}
        </AppText>
        <AppText variant="supporting" color={colors.mutedText}>
          {address.locality}, {address.city}, {address.state} - {address.pinCode}
        </AppText>
        {(onEdit || onDelete) && (
          <View style={styles.actions}>
            {onEdit ? (
              <Pressable onPress={onEdit} style={styles.actionBtn}>
                <Pencil size={13} color={colors.primary} />
                <AppText variant="statusBadge" color={colors.primary}>
                  Edit
                </AppText>
              </Pressable>
            ) : null}
            {onDelete ? (
              <Pressable onPress={onDelete} style={styles.actionBtn}>
                <Trash2 size={13} color={colors.error} />
                <AppText variant="statusBadge" color={colors.error}>
                  Delete
                </AppText>
              </Pressable>
            ) : null}
          </View>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  selected: {
    borderColor: colors.primary,
    backgroundColor: colors.warmBackground,
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceSecondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { flex: 1, gap: 3 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  oosBadge: {
    backgroundColor: colors.errorBackground,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: radius.sm,
  },
  actions: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.xs },
  actionBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 4 },
});
