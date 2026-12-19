import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiRequest } from '../src/api';
import { PrimaryButton, StatusBadge } from '../src/components/Ui';
import { colors, radius } from '../src/theme';

const CATEGORIES = ['Missing/wrong item', 'Late delivery', 'Payment / refund', 'Table booking issue', 'Safety'];

/**
 * C40–C42: Support Hub & Ticket Creation
 */
export default function SupportScreen() {
  const router = useRouter();
  const [tickets, setTickets] = useState<any[]>([]);
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const load = () => {
    apiRequest<any[]>('/support/tickets')
      .then(setTickets)
      .catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  const submitTicket = async () => {
    if (message.trim().length < 4) {
      Alert.alert('Describe your issue', 'Please enter a short description so our support team can help.');
      return;
    }
    setSubmitting(true);
    try {
      await apiRequest('/support/tickets', {
        method: 'POST',
        body: { category, message: message.trim() },
      });
      setMessage('');
      load();
      Alert.alert('Ticket created', 'Our support team has received your case.');
    } catch (e: any) {
      Alert.alert('Error', e.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={s.safe}>
      <View style={s.head}>
        <Pressable onPress={() => router.back()} style={s.back}>
          <Ionicons name="arrow-back" size={24} color={colors.ink} />
        </Pressable>
        <Text style={s.title}>Help & support</Text>
      </View>

      <ScrollView contentContainerStyle={s.body}>
        <View style={s.card}>
          <Text style={s.cardTitle}>Raise a support ticket</Text>
          <View style={s.pills}>
            {CATEGORIES.map((c) => (
              <Pressable key={c} style={[s.pill, category === c && s.pillActive]} onPress={() => setCategory(c)}>
                <Text style={[s.pillTxt, category === c && { color: '#fff' }]}>{c}</Text>
              </Pressable>
            ))}
          </View>
          <TextInput
            value={message}
            onChangeText={setMessage}
            multiline
            placeholder="Share order/booking reference and what went wrong..."
            placeholderTextColor={colors.inkMuted}
            style={s.input}
          />
          <View style={{ marginTop: 12 }}>
            <PrimaryButton label="Submit support request" loading={submitting} onPress={submitTicket} />
          </View>
        </View>

        <Text style={s.section}>Your support cases ({tickets.length})</Text>
        {tickets.map((tkt) => (
          <View key={tkt.id} style={s.card}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={s.cardTitle}>{tkt.category}</Text>
              <StatusBadge label={tkt.status} tone={tkt.status === 'RESOLVED' ? 'success' : 'warning'} />
            </View>
            {tkt.messages.map((m: any) => (
              <Text key={m.id} style={s.msg}>
                • {m.body}
              </Text>
            ))}
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.canvas },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
  back: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 22, fontWeight: '800', color: colors.ink },
  body: { padding: 16, gap: 14 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.line,
  },
  cardTitle: { fontSize: 16, fontWeight: '800', color: colors.ink },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  pill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.canvas,
  },
  pillActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  pillTxt: { fontSize: 12, fontWeight: '700', color: colors.inkSecondary },
  input: {
    marginTop: 12,
    minHeight: 80,
    backgroundColor: colors.canvas,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 12,
    color: colors.ink,
    textAlignVertical: 'top',
  },
  section: { fontSize: 17, fontWeight: '800', color: colors.ink, marginTop: 6 },
  msg: { fontSize: 13, color: colors.inkSecondary, marginTop: 6 },
});
