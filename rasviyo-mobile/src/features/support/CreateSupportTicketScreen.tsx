import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppButton } from '@/components/buttons/AppButton';
import { AppText } from '@/components/common/AppText';
import { FilterChip } from '@/components/common/FilterChip';
import { AppInput } from '@/components/inputs/AppInput';
import { AppHeader } from '@/components/layout/AppHeader';
import { AppScreen } from '@/components/layout/AppScreen';
import type { RootStackParamList } from '@/navigation/types';
import { customerApi } from '@/services/customerApi';
import { useAppStore } from '@/store/useAppStore';
import { colors, spacing } from '@/theme';
import type { SupportTicket } from '@/types/domain';
import { supportTicketSchema } from '@/validation/schemas';

type Props = NativeStackScreenProps<RootStackParamList, 'CreateSupportTicket'>;

const CATEGORIES: { key: SupportTicket['category']; label: string }[] = [
  { key: 'MISSING_ITEM', label: 'Missing Item' },
  { key: 'LATE_DELIVERY', label: 'Late Delivery' },
  { key: 'PAYMENT', label: 'Payment / Refund' },
  { key: 'QUALITY', label: 'Food Quality' },
  { key: 'GENERAL', label: 'General Help' },
];

/**
 * R194 Create Support Ticket
 */
export function CreateSupportTicketScreen({ navigation, route }: Props) {
  const [category, setCategory] = useState<SupportTicket['category']>('PAYMENT');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const createTicket = useAppStore((s) => s.createTicket);
  const showToast = useAppStore((s) => s.showToast);

  const handleSubmit = async () => {
    const parsed = supportTicketSchema.safeParse({
      category,
      subject,
      message,
      orderId: route.params?.orderId,
    });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      parsed.error.issues.forEach((i) => {
        if (i.path[0]) next[String(i.path[0])] = i.message;
      });
      setErrors(next);
      return;
    }
    setErrors({});
    const created = createTicket(parsed.data);
    customerApi.submitSupportTicket(parsed.data).catch(() => {});
    showToast('success', 'Support ticket created! Opening live chat.');
    navigation.replace('SupportTicketDetail', { ticketId: created.id, mode: 'chat' });
  };

  return (
    <AppScreen scroll keyboardAware backgroundColor={colors.appBackground}>
      <AppHeader title="Create Support Ticket" onBack={() => navigation.goBack()} />
      <View style={styles.content}>
        <AppText variant="inputLabel">Issue Category</AppText>
        <View style={styles.chips}>
          {CATEGORIES.map((c) => (
            <FilterChip
              key={c.key}
              label={c.label}
              active={category === c.key}
              onPress={() => setCategory(c.key)}
            />
          ))}
        </View>
        <AppInput
          label="Short Summary"
          value={subject}
          onChangeText={setSubject}
          placeholder="e.g., Refund status for cancelled order"
          error={errors.subject}
        />
        <AppInput
          label="Describe Your Issue"
          value={message}
          onChangeText={setMessage}
          multiline
          numberOfLines={4}
          placeholder="Share order details so our specialist can resolve this quickly"
          error={errors.message}
        />
        <AppButton label="Submit & Start Chat" onPress={handleSubmit} />
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, gap: spacing.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
});
