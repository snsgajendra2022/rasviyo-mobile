import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  Bell,
  Gift,
  Heart,
  HelpCircle,
  LayoutGrid,
  MapPin,
  RefreshCcw,
  Settings,
  Shield,
  UserCheck,
} from 'lucide-react-native';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { AppButton } from '@/components/buttons/AppButton';
import { AppText } from '@/components/common/AppText';
import { Avatar } from '@/components/common/Avatar';
import { ProfileMenuItem } from '@/components/common/ProfileMenuItem';
import { AppHeader } from '@/components/layout/AppHeader';
import { AppScreen } from '@/components/layout/AppScreen';
import { Divider } from '@/components/layout/Divider';
import { BRAND } from '@/config/brand';
import { ENV } from '@/config/env';
import type { RootStackParamList } from '@/navigation/types';
import { useAppStore } from '@/store/useAppStore';
import { useAuthStore } from '@/store/useAuthStore';
import { colors, radius, shadows, spacing } from '@/theme';

/**
 * R183 Customer Profile
 */
export function ProfileScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const user = useAuthStore((s) => s.user);
  const isGuest = useAuthStore((s) => s.isGuest);
  const favorites = useAppStore((s) => s.favorites);
  const notifications = useAppStore((s) => s.notifications);
  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <AppScreen scroll backgroundColor={colors.appBackground}>
      <AppHeader title="Profile" subtitle={`${BRAND.appName} Account & Preferences`} />

      <View style={styles.content}>
        <View style={styles.profileCard}>
          <Avatar name={user?.name ?? 'Aarav Sharma'} size={72} />
          <View style={{ flex: 1, gap: 2 }}>
            <AppText variant="screenTitle" style={{ fontSize: 20 }}>
              {user?.name ?? 'Aarav Sharma'}
            </AppText>
            <AppText variant="supporting" color={colors.secondaryText}>
              {user?.phoneE164 ?? '+91 9876543210'}
            </AppText>
            <AppText variant="supporting" color={colors.primary}>
              {isGuest ? 'Guest Mode' : `${user?.loyaltyPoints ?? 480} Rasviyo Points · Plus Member`}
            </AppText>
          </View>
          <AppButton
            size="sm"
            fullWidth={false}
            variant="secondary"
            label={isGuest ? 'Sign In' : 'Edit'}
            onPress={() =>
              isGuest ? navigation.navigate('Login', { mode: 'mobile' }) : navigation.navigate('EditProfile')
            }
          />
        </View>

        <View style={styles.groupCard}>
          <ProfileMenuItem
            icon={<MapPin size={19} color={colors.primary} />}
            title="Saved Addresses"
            subtitle="Home, Work & serviceable zones"
            onPress={() => navigation.navigate('SavedAddresses')}
          />
          <Divider verticalMargin={0} />
          <ProfileMenuItem
            icon={<Heart size={19} color={colors.primary} />}
            title="Saved Restaurants"
            subtitle="Your favourited kitchens"
            badge={favorites.length ? String(favorites.length) : undefined}
            onPress={() => navigation.navigate('Favorites')}
          />
          <Divider verticalMargin={0} />
          <ProfileMenuItem
            icon={<Gift size={19} color={colors.primary} />}
            title="Rewards, Referrals & Membership"
            subtitle="Earn points & unlock free delivery"
            onPress={() => navigation.navigate('Rewards', { tab: 'points' })}
          />
          <Divider verticalMargin={0} />
          <ProfileMenuItem
            icon={<Bell size={19} color={colors.primary} />}
            title="Notifications"
            subtitle="Order alerts & local offers"
            badge={unreadCount ? `${unreadCount} new` : undefined}
            onPress={() => navigation.navigate('Notifications')}
          />
        </View>

        <View style={styles.groupCard}>
          <ProfileMenuItem
            icon={<HelpCircle size={19} color={colors.primary} />}
            title="Help Center & FAQs"
            subtitle="Support chat & order tickets"
            onPress={() => navigation.navigate('HelpCenter', { tab: 'home' })}
          />
          <Divider verticalMargin={0} />
          <ProfileMenuItem
            icon={<RefreshCcw size={19} color={colors.primary} />}
            title="Refund Status"
            subtitle="Track automatic & cancelled order refunds"
            onPress={() => navigation.navigate('RefundStatus')}
          />
          <Divider verticalMargin={0} />
          <ProfileMenuItem
            icon={<Shield size={19} color={colors.primary} />}
            title="Privacy & Notifications"
            subtitle="Manage alerts and data preferences"
            onPress={() => navigation.navigate('PrivacySettings')}
          />
          <Divider verticalMargin={0} />
          <ProfileMenuItem
            icon={<Settings size={19} color={colors.primary} />}
            title="App Settings"
            subtitle="Language (English / हिंदी), account & logout"
            onPress={() => navigation.navigate('Settings')}
          />
        </View>

        {/* Separate Development & Client Review Mode (Section 25) */}
        {ENV.enableApprovalGallery ? (
          <View style={styles.reviewCard}>
            <ProfileMenuItem
              icon={<LayoutGrid size={19} color={colors.primary} />}
              title="Client Approval Gallery (200 Screens)"
              subtitle="Separate dev/client review mode · R001–R200"
              badge="Review Mode"
              onPress={() => navigation.navigate('ApprovalGallery')}
            />
          </View>
        ) : null}

        <View style={styles.footNote}>
          <UserCheck size={14} color={colors.mutedText} />
          <AppText variant="supporting" color={colors.mutedText} align="center">
            {BRAND.appName} v1.0.0 · {BRAND.tagline}
          </AppText>
        </View>
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, gap: spacing.md },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    ...shadows.xs,
  },
  groupCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  reviewCard: {
    backgroundColor: colors.warmBackground,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: '#FFE0CC',
    overflow: 'hidden',
  },
  footNote: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
    paddingVertical: spacing.xs,
  },
});
