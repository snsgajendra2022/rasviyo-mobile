import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { Home, ReceiptText, Search, Tag, User } from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/common/AppText';
import { useAppStore } from '@/store/useAppStore';
import { colors, dimensions, shadows, spacing } from '@/theme';

const TAB_ICONS: Record<string, typeof Home> = {
  HomeTab: Home,
  SearchTab: Search,
  OffersTab: Tag,
  OrdersTab: ReceiptText,
  ProfileTab: User,
};

export function BottomNavigation({ state, descriptors, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const activeOrdersCount = useAppStore(
    (s) =>
      s.orders.filter(
        (o) => !['DELIVERED', 'CANCELLED', 'REJECTED'].includes(o.status)
      ).length
  );

  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 10) }]}>
      {state.routes.map((route, index) => {
        const { options } = descriptors[route.key];
        const label =
          typeof options.tabBarLabel === 'string'
            ? options.tabBarLabel
            : options.title ?? route.name;
        const isFocused = state.index === index;
        const Icon = TAB_ICONS[route.name] ?? Home;

        const onPress = () => {
          const event = navigation.emit({
            type: 'tabPress',
            target: route.key,
            canPreventDefault: true,
          });
          if (!isFocused && !event.defaultPrevented) {
            navigation.navigate(route.name);
          }
        };

        return (
          <Pressable
            key={route.key}
            accessibilityRole="button"
            accessibilityState={{ selected: isFocused }}
            onPress={onPress}
            style={styles.item}
          >
            <View style={styles.iconWrap}>
              <Icon
                size={dimensions.navIconSize}
                color={isFocused ? colors.primary : colors.mutedText}
                strokeWidth={isFocused ? 2.3 : 1.9}
              />
              {route.name === 'OrdersTab' && activeOrdersCount > 0 ? (
                <View style={styles.badge}>
                  <AppText variant="statusBadge" color={colors.white} style={styles.badgeText}>
                    {activeOrdersCount}
                  </AppText>
                </View>
              ) : null}
            </View>
            <AppText
              variant="bottomNav"
              color={isFocused ? colors.primary : colors.secondaryText}
              numberOfLines={1}
            >
              {label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.xs,
    ...shadows.sheet,
  },
  item: {
    flex: 1,
    minHeight: dimensions.touchTargetMin,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  iconWrap: { position: 'relative' },
  badge: {
    position: 'absolute',
    top: -5,
    right: -10,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  badgeText: { fontSize: 10, lineHeight: 13 },
});
