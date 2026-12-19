import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Send } from 'lucide-react-native';
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppIconButton } from '@/components/buttons/AppIconButton';
import { AppText } from '@/components/common/AppText';
import { AppInput } from '@/components/inputs/AppInput';
import { AppHeader } from '@/components/layout/AppHeader';
import { AppScreen } from '@/components/layout/AppScreen';
import type { RootStackParamList } from '@/navigation/types';
import { useAppStore } from '@/store/useAppStore';
import { colors, radius, spacing } from '@/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'SupportTicketDetail'>;

/**
 * R193 Support Chat & R195 Support Ticket Details
 */
export function SupportTicketDetailScreen({ navigation, route }: Props) {
  const tickets = useAppStore((s) => s.tickets);
  const replyToTicket = useAppStore((s) => s.replyToTicket);
  const [draft, setDraft] = useState('');

  const ticket = tickets.find((t) => t.id === route.params.ticketId) ?? tickets[0];

  const handleSend = () => {
    if (!draft.trim()) return;
    replyToTicket(ticket.id, draft.trim());
    setDraft('');
  };

  return (
    <AppScreen
      scroll
      keyboardAware
      backgroundColor={colors.appBackground}
      stickyFooter={
        <View style={styles.composer}>
          <View style={{ flex: 1 }}>
            <AppInput
              value={draft}
              onChangeText={setDraft}
              placeholder="Write a message to Rasviyo Care..."
              onSubmitEditing={handleSend}
            />
          </View>
          <AppIconButton
            variant="primary"
            icon={<Send size={18} color={colors.white} />}
            accessibilityLabel="Send message"
            onPress={handleSend}
          />
        </View>
      }
    >
      <AppHeader
        title={`Ticket #${ticket.id}`}
        subtitle={`${ticket.status} · ${ticket.subject}`}
        onBack={() => navigation.goBack()}
      />

      <View style={styles.content}>
        {ticket.messages.map((msg) => {
          const isMe = msg.sender === 'CUSTOMER';
          return (
            <View
              key={msg.id}
              style={[styles.bubble, isMe ? styles.bubbleMe : styles.bubbleSupport]}
            >
              <AppText variant="body" color={isMe ? colors.white : colors.primaryText}>
                {msg.text}
              </AppText>
              <AppText
                variant="supporting"
                color={isMe ? 'rgba(255,255,255,0.78)' : colors.mutedText}
                style={{ fontSize: 11, marginTop: 4 }}
              >
                {msg.createdAt}
              </AppText>
            </View>
          );
        })}
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, gap: spacing.sm },
  bubble: {
    maxWidth: '84%',
    padding: spacing.sm + 2,
    borderRadius: radius.lg,
  },
  bubbleMe: {
    alignSelf: 'flex-end',
    backgroundColor: colors.primary,
    borderBottomRightRadius: 4,
  },
  bubbleSupport: {
    alignSelf: 'flex-start',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderBottomLeftRadius: 4,
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    padding: spacing.sm,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
});
