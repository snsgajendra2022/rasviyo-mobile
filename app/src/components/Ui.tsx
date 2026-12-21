import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useApp } from '../context/AppContext';
import { formatINR, t } from '../i18n';
import { colors, radius } from '../theme';

/**
 * Accessible dietary badge — uses shape + color + explicit text label (Blueprint 02-UI-UX.md)
 */
export function DietaryBadge({ diet }: { diet: 'VEG' | 'NON_VEG' | 'EGG' }) {
  const { locale } = useApp();
  const isVeg = diet === 'VEG';
  const color = isVeg ? colors.veg : diet === 'EGG' ? colors.egg : colors.nonVeg;
  const label = isVeg ? t(locale, 'dietVeg') : diet === 'EGG' ? t(locale, 'dietEgg') : t(locale, 'dietNonVeg');
  return (
    <View style={s.dietWrap} accessibilityLabel={label}>
      <View style={[s.dietBox, { borderColor: color }]}>
        <View style={[s.dietDot, { backgroundColor: color, borderRadius: isVeg ? 4 : 1 }]} />
      </View>
      <Text style={[s.dietText, { color }]}>{label}</Text>
    </View>
  );
}

export function StatusBadge({
  label,
  tone = 'neutral',
}: {
  label: string;
  tone?: 'neutral' | 'success' | 'warning' | 'error' | 'primary';
}) {
  const bgMap = {
    neutral: '#EFEAE4',
    success: colors.successSoft,
    warning: colors.warningSoft,
    error: colors.errorSoft,
    primary: colors.primarySoft,
  };
  const fgMap = {
    neutral: colors.inkSecondary,
    success: colors.success,
    warning: colors.warning,
    error: colors.error,
    primary: colors.primary,
  };
  return (
    <View style={[s.badge, { backgroundColor: bgMap[tone] }]}>
      <Text style={[s.badgeText, { color: fgMap[tone] }]}>{label}</Text>
    </View>
  );
}

export function PrimaryButton({
  label,
  onPress,
  disabled,
  loading,
  variant = 'primary',
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  variant?: 'primary' | 'secondary' | 'danger';
}) {
  const bg =
    variant === 'danger' ? colors.error : variant === 'secondary' ? colors.primarySoft : colors.primary;
  const fg = variant === 'secondary' ? colors.primary : '#FFFFFF';
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      style={({ pressed }) => [
        s.btn,
        { backgroundColor: bg, opacity: disabled ? 0.5 : pressed ? 0.88 : 1 },
      ]}
    >
      {loading ? <ActivityIndicator color={fg} /> : <Text style={[s.btnText, { color: fg }]}>{label}</Text>}
    </Pressable>
  );
}

export function OfflineBanner() {
  const { apiOffline, locale, refreshAll } = useApp();
  if (!apiOffline) return null;
  return (
    <Pressable onPress={refreshAll} style={s.offlineBar}>
      <Ionicons name="cloud-offline-outline" size={16} color={colors.warning} />
      <Text style={s.offlineText}>{t(locale, 'offlineBanner')}</Text>
      <Text style={s.offlineRetry}>{t(locale, 'retry')}</Text>
    </Pressable>
  );
}

export function MiniCartBar() {
  const { cart, locale } = useApp();
  const router = useRouter();
  if (!cart || cart.lines.length === 0) return null;
  const totalCount = cart.lines.reduce((sum, l) => sum + l.quantity, 0);

  return (
    <Pressable style={s.miniCart} onPress={() => router.push('/cart')} accessibilityRole="button">
      <View>
        <Text style={s.miniCartTitle}>
          {totalCount} {totalCount === 1 ? t(locale, 'itemSingular') : t(locale, 'itemPlural')} · {formatINR(cart.subtotalMinor)}
        </Text>
        <Text style={s.miniCartSub} numberOfLines={1}>
          {cart.outletName}
        </Text>
      </View>
      <View style={s.miniCartCta}>
        <Text style={s.miniCartCtaText}>{t(locale, 'viewCart')}</Text>
        <Ionicons name="arrow-forward" size={16} color={colors.primaryDark} />
      </View>
    </Pressable>
  );
}

export function BottomNav({ active }: { active: 'home' | 'explore' | 'dining' | 'orders' | 'account' }) {
  const router = useRouter();
  const { locale } = useApp();
  const tabs: {
    key: 'home' | 'explore' | 'dining' | 'orders' | 'account';
    route: '/home' | '/explore' | '/dining' | '/orders' | '/account';
    icon: keyof typeof Ionicons.glyphMap;
    activeIcon: keyof typeof Ionicons.glyphMap;
    label: string;
  }[] = [
    { key: 'home', route: '/home', icon: 'home-outline', activeIcon: 'home', label: t(locale, 'navHome') },
    { key: 'explore', route: '/explore', icon: 'compass-outline', activeIcon: 'compass', label: t(locale, 'navExplore') },
    { key: 'dining', route: '/dining', icon: 'restaurant-outline', activeIcon: 'restaurant', label: t(locale, 'navDining') },
    { key: 'orders', route: '/orders', icon: 'receipt-outline', activeIcon: 'receipt', label: t(locale, 'navOrders') },
    { key: 'account', route: '/account', icon: 'person-outline', activeIcon: 'person', label: t(locale, 'navAccount') },
  ];

  return (
    <View style={s.nav}>
      {tabs.map((tab) => {
        const isActive = active === tab.key;
        return (
          <Pressable
            key={tab.key}
            style={s.navItem}
            onPress={() => {
              if (!isActive) router.replace(tab.route);
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: isActive }}
          >
            <Ionicons
              name={isActive ? tab.activeIcon : tab.icon}
              size={22}
              color={isActive ? colors.primary : colors.inkMuted}
            />
            <Text style={[s.navLabel, isActive && s.navActive]}>{tab.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  dietWrap: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  dietBox: {
    width: 14,
    height: 14,
    borderWidth: 1.5,
    borderRadius: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dietDot: { width: 7, height: 7 },
  dietText: { fontSize: 11, fontWeight: '800', letterSpacing: 0.4 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.sm, alignSelf: 'flex-start' },
  badgeText: { fontSize: 11, fontWeight: '700' },
  btn: {
    minHeight: 48,
    borderRadius: radius.md,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnText: { fontSize: 15, fontWeight: '800' },
  offlineBar: {
    backgroundColor: colors.warningSoft,
    paddingHorizontal: 16,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  offlineText: { flex: 1, fontSize: 12, color: colors.warning, fontWeight: '600' },
  offlineRetry: { fontSize: 12, color: colors.primary, fontWeight: '800' },
  miniCart: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 84,
    backgroundColor: colors.primary,
    borderRadius: radius.lg,
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    shadowColor: '#231D25',
    shadowOpacity: 0.16,
    shadowRadius: 10,
    elevation: 4,
  },
  miniCartTitle: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
  miniCartSub: { color: '#E8DCEB', fontSize: 12, marginTop: 2, maxWidth: 180 },
  miniCartCta: {
    backgroundColor: colors.accent,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  miniCartCtaText: { color: colors.primaryDark, fontWeight: '800', fontSize: 13 },
  nav: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 74,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingBottom: 6,
  },
  navItem: { alignItems: 'center', justifyContent: 'center', minWidth: 56, minHeight: 48, gap: 3 },
  navLabel: { color: colors.inkMuted, fontSize: 11, fontWeight: '600' },
  navActive: { color: colors.primary, fontWeight: '800' },
});
