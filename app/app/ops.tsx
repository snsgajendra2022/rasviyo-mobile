import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiRequest } from '../src/api';
import { PrimaryButton, StatusBadge } from '../src/components/Ui';
import { formatINR } from '../src/i18n';
import { colors, radius } from '../src/theme';

/**
 * A04–A55: Khana Khajana Operations, Finance Ledger & Integration Hub Command Center
 */
export default function OpsConsoleScreen() {
  const router = useRouter();
  const [dashboard, setDashboard] = useState<any>(null);
  const [connections, setConnections] = useState<any[]>([]);
  const [conflicts, setConflicts] = useState<any[]>([]);
  const [journals, setJournals] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [dash, conns, confs, jrns, aud] = await Promise.all([
        apiRequest<any>('/ops/dashboard', { asDemoUser: 'u_ops_1' }),
        apiRequest<any[]>('/ops/integrations/connections', { asDemoUser: 'u_ops_1' }),
        apiRequest<any[]>('/ops/integrations/conflicts', { asDemoUser: 'u_ops_1' }),
        apiRequest<any[]>('/ops/ledger/journals', { asDemoUser: 'u_ops_1' }),
        apiRequest<any[]>('/ops/audit', { asDemoUser: 'u_ops_1' }),
      ]);
      setDashboard(dash);
      setConnections(conns);
      setConflicts(confs);
      setJournals(jrns);
      setAuditLogs(aud);
    } catch (e: any) {
      Alert.alert('Ops load error', e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const resolveConflict = async (id: string) => {
    await apiRequest(`/ops/integrations/conflicts/${id}/resolve`, {
      method: 'POST',
      asDemoUser: 'u_ops_1',
      body: { resolutionNote: 'Canonical price verified with restaurant manager' },
    });
    load();
  };

  const activateConn = async (id: string) => {
    await apiRequest(`/ops/integrations/connections/${id}/activate`, {
      method: 'POST',
      asDemoUser: 'u_ops_1',
    });
    load();
  };

  return (
    <SafeAreaView style={s.safe}>
      <View style={s.head}>
        <Pressable onPress={() => router.back()} style={s.back}>
          <Ionicons name="arrow-back" size={24} color={colors.ink} />
        </Pressable>
        <View>
          <Text style={s.title}>Operations Console</Text>
          <Text style={s.sub}>Dispatch, Finance Ledger & Integration Hub</Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={s.body}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={colors.primary} />}
      >
        {dashboard && (
          <View style={s.grid}>
            <Kpi label="Active Orders" value={dashboard.activeOrders} />
            <Kpi label="Unassigned" value={dashboard.unassignedDeliveries} />
            <Kpi label="Bookings" value={dashboard.totalReservations} />
            <Kpi label="Open Tickets" value={dashboard.openTickets} />
            <Kpi label="Active Links" value={dashboard.activeConnections} />
            <Kpi label="Ledger Journals" value={dashboard.ledgerJournalCount} />
          </View>
        )}

        <Text style={s.section}>Integration Hub Connections (A49–A55)</Text>
        {connections.map((c) => (
          <View key={c.id} style={s.card}>
            <View style={s.row}>
              <Text style={s.cardTitle}>{c.providerName}</Text>
              <StatusBadge label={c.status} tone={c.status === 'ACTIVE' ? 'success' : 'warning'} />
            </View>
            <Text style={s.sub}>
              {c.outletName} · {c.connectorClass} · Lag {c.syncLagSeconds}s
            </Text>
            {c.status !== 'ACTIVE' && (
              <View style={{ marginTop: 10 }}>
                <PrimaryButton label="Activate connection" variant="secondary" onPress={() => activateConn(c.id)} />
              </View>
            )}
          </View>
        ))}

        <Text style={s.section}>Integration Conflicts Queue ({conflicts.length})</Text>
        {conflicts.map((cf) => (
          <View key={cf.id} style={s.card}>
            <View style={s.row}>
              <Text style={s.cardTitle}>{cf.type}</Text>
              <StatusBadge label={cf.status} tone={cf.status === 'RESOLVED' ? 'success' : 'error'} />
            </View>
            <Text style={s.sub}>{cf.summary}</Text>
            {cf.status === 'OPEN' && (
              <View style={{ marginTop: 10 }}>
                <PrimaryButton label="Resolve with audit" onPress={() => resolveConflict(cf.id)} />
              </View>
            )}
          </View>
        ))}

        <Text style={s.section}>Double-Entry Ledger Journals ({journals.length})</Text>
        {journals.length === 0 ? (
          <Text style={s.sub}>No journals posted yet. Place an order to see balanced debit/credit entries.</Text>
        ) : (
          journals.slice(0, 6).map((j) => (
            <View key={j.id} style={s.card}>
              <Text style={s.cardTitle}>
                {j.sourceType} · {j.id}
              </Text>
              {j.entries.map((e: any, idx: number) => (
                <Text key={idx} style={s.sub}>
                  {e.account}: {e.debitMinor > 0 ? `DR ${formatINR(e.debitMinor)}` : `CR ${formatINR(e.creditMinor)}`}
                </Text>
              ))}
            </View>
          ))
        )}

        <Text style={s.section}>Recent Audit Trail ({auditLogs.length})</Text>
        {auditLogs.slice(0, 6).map((a) => (
          <View key={a.id} style={s.card}>
            <Text style={s.cardTitle}>{a.action}</Text>
            <Text style={s.sub}>
              Actor: {a.actorRole} · Object: {a.objectId} {a.reason ? `· ${a.reason}` : ''}
            </Text>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

function Kpi({ label, value }: { label: string; value: number }) {
  return (
    <View style={s.kpiCard}>
      <Text style={s.kpiLabel}>{label}</Text>
      <Text style={s.kpiVal}>{value}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.canvas },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
  back: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 22, fontWeight: '800', color: colors.ink },
  sub: { fontSize: 12, color: colors.inkSecondary, marginTop: 4, lineHeight: 17 },
  body: { padding: 16, gap: 12, paddingBottom: 40 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpiCard: {
    width: '31%',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.line,
  },
  kpiLabel: { fontSize: 11, fontWeight: '700', color: colors.inkSecondary },
  kpiVal: { fontSize: 20, fontWeight: '800', color: colors.primary, marginTop: 4 },
  section: { fontSize: 17, fontWeight: '800', color: colors.ink, marginTop: 10 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.line,
  },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  cardTitle: { fontSize: 14, fontWeight: '800', color: colors.ink, flex: 1 },
});
