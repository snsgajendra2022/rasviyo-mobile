import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React from 'react';
import { StyleSheet, Switch, View } from 'react-native';
import { AppText } from '@/components/common/AppText';
import { AppHeader } from '@/components/layout/AppHeader';
import { AppScreen } from '@/components/layout/AppScreen';
import { Divider } from '@/components/layout/Divider';
import type { RootStackParamList } from '@/navigation/types';
import { useAppStore } from '@/store/useAppStore';
import { colors, radius, spacing } from '@/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'PrivacySettings'>;

/**
 * R198 Privacy and Notification Preferences
 */
export function PrivacySettingsScreen({ navigation }: Props) {
  const privacyPrefs = useAppStore((s) => s.privacyPrefs);
  const setPrivacyPref = useAppStore((s) => s.setPrivacyPref);

  const items: { key: keyof typeof privacyPrefs; title: string; subtitle: string }[] = [
    {
      key: 'orderUpdates',
      title: 'Live Order & Delivery Updates',
      subtitle: 'Essential status updates from restaurant acceptance to doorstep handoff',
    },
    {
      key: 'offerAlerts',
      title: 'Curated Offers & Coupon Alerts',
      subtitle: 'Personalized savings from serviceable restaurants in your city',
    },
    {
      key: 'whatsappAlerts',
      title: 'WhatsApp Receipts & Alerts',
      subtitle: 'Receive order confirmations and GST invoices on WhatsApp',
    },
    {
      key: 'personalizedRecs',
      title: 'Personalized Dish Recommendations',
      subtitle: 'Use order history to highlight favourite cuisines and dietary choices',
    },
  ];

  return (
    <AppScreen scroll backgroundColor={colors.appBackground}>
      <AppHeader title="Privacy & Notifications" onBack={() => navigation.goBack()} />

      <View style={styles.content}>
        <View style={styles.card}>
          {items.map((item, idx) => (
            <React.Fragment key={item.key}>
              <View style={styles.row}>
                <View style={{ flex: 1 }}>
                  <AppText variant="foodItemName">{item.title}</AppText>
                  <AppText variant="supporting" color={colors.secondaryText}>
                    {item.subtitle}
                  </AppText>
                </View>
                <Switch
                  value={privacyPrefs[item.key]}
                  onValueChange={(v) => setPrivacyPref(item.key, v)}
                  trackColor={{ false: colors.border, true: colors.primaryLight }}
                  thumbColor={privacyPrefs[item.key] ? colors.primary : colors.white}
                />
              </View>
              {idx < items.length - 1 ? <Divider verticalMargin={0} /> : null}
            </React.Fragment>
          ))}
        </View>
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
  },
});
