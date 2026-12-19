import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ChevronDown, ChevronUp, MessageSquarePlus } from 'lucide-react-native';
import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppButton } from '@/components/buttons/AppButton';
import { AppText } from '@/components/common/AppText';
import { AppHeader } from '@/components/layout/AppHeader';
import { AppScreen } from '@/components/layout/AppScreen';
import { SegmentedTabs } from '@/components/layout/SegmentedTabs';
import { SEED_FAQS } from '@/mocks/seedData';
import type { RootStackParamList } from '@/navigation/types';
import { useAppStore } from '@/store/useAppStore';
import { colors, radius, spacing } from '@/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'HelpCenter'>;

/**
 * R191 Help Center & R192 Frequently Asked Questions
 */
export function HelpCenterScreen({ navigation, route }: Props) {
  const [tab, setTab] = useState<'home' | 'faq'>(route.params?.tab ?? 'home');
  const [openFaq, setOpenFaq] = useState<string | null>(SEED_FAQS[0].id);
  const tickets = useAppStore((s) => s.tickets);

  return (
    <AppScreen scroll backgroundColor={colors.appBackground}>
      <AppHeader
        title="Help Center"
        subtitle="24×7 Rasviyo Care"
        onBack={() => navigation.goBack()}
      />

      <View style={styles.content}>
        <SegmentedTabs
          value={tab}
          onChange={setTab}
          items={[
            { key: 'home', label: 'My Tickets', badge: tickets.length },
            { key: 'faq', label: 'FAQs' },
          ]}
        />

        {tab === 'home' ? (
          <View style={{ gap: spacing.sm }}>
            <AppButton
              label="Create New Support Ticket"
              leftIcon={<MessageSquarePlus size={18} color={colors.white} />}
              onPress={() => navigation.navigate('CreateSupportTicket', {})}
            />
            {tickets.map((tkt) => (
              <Pressable
                key={tkt.id}
                style={styles.card}
                onPress={() =>
                  navigation.navigate('SupportTicketDetail', { ticketId: tkt.id, mode: 'chat' })
                }
              >
                <View style={styles.rowBetween}>
                  <AppText variant="foodItemName" style={{ flex: 1 }}>
                    {tkt.subject}
                  </AppText>
                  <AppText
                    variant="statusBadge"
                    color={tkt.status === 'RESOLVED' ? colors.success : colors.primary}
                  >
                    {tkt.status}
                  </AppText>
                </View>
                <AppText variant="supporting" color={colors.secondaryText}>
                  {tkt.category.replace('_', ' ')} · {tkt.createdAt}
                </AppText>
              </Pressable>
            ))}
          </View>
        ) : (
          <View style={{ gap: spacing.sm }}>
            {SEED_FAQS.map((f) => {
              const expanded = openFaq === f.id;
              return (
                <Pressable
                  key={f.id}
                  style={styles.card}
                  onPress={() => setOpenFaq(expanded ? null : f.id)}
                >
                  <View style={styles.rowBetween}>
                    <AppText variant="foodItemName" style={{ flex: 1 }}>
                      {f.q}
                    </AppText>
                    {expanded ? (
                      <ChevronUp size={18} color={colors.primary} />
                    ) : (
                      <ChevronDown size={18} color={colors.secondaryText} />
                    )}
                  </View>
                  {expanded ? (
                    <AppText variant="body" color={colors.secondaryText}>
                      {f.a}
                    </AppText>
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        )}
      </View>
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
    gap: spacing.xs,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
});
