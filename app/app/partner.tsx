import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiRequest } from '../src/api';
import { PrimaryButton, StatusBadge } from '../src/components/Ui';
import { useApp } from '../src/context/AppContext';
import { formatINR, formatOrderStatus, formatReservationStatus, t } from '../src/i18n';
import { colors, radius } from '../src/theme';
import { safeGoBack } from '../src/utils/navigation';

/**
 * R05–R36: Rasviyo Restaurant Partner Portal (Orders, Kitchen Queue, Reservations, Connected Channels)
 */
export default function PartnerPortalScreen() {
  const router = useRouter();
  const { locale, logout } = useApp();
  const [outlets, setOutlets] = useState<any[]>([]);
  const [selectedOutletId, setSelectedOutletId] = useState('ALL');
  const [orders, setOrders] = useState<any[]>([]);
  const [reservations, setReservations] = useState<any[]>([]);
  const [connections, setConnections] = useState<any[]>([]);
  const [tab, setTab] = useState<'orders' | 'reservations' | 'connectors'>('orders');
  const [orderFilter, setOrderFilter] = useState<'ALL' | 'SUBMITTED' | 'ACCEPTED' | 'PREPARING' | 'READY_FOR_PICKUP'>('ALL');
  const [sourceFilter, setSourceFilter] = useState<'ALL' | 'WEBSITE' | 'RASVIYO_MOBILE' | 'RASVIYO_WEB' | 'POS' | 'QR_MENU'>('ALL');
  const [loading, setLoading] = useState(false);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [outRes, ordRes, connRes] = await Promise.all([
        apiRequest<any[]>('/partner/outlets', { asDemoUser: 'u_partner_1' }),
        apiRequest<any[]>(
          `/partner/orders?outletId=${encodeURIComponent(selectedOutletId)}&source=${encodeURIComponent(sourceFilter)}`,
          { asDemoUser: 'u_partner_1' },
        ),
        apiRequest<any[]>('/partner/integrations/connections', { asDemoUser: 'u_partner_1' }),
      ]);
      const resOutlet = selectedOutletId === 'ALL' ? outRes[0]?.id : selectedOutletId;
      const resData = resOutlet
        ? await apiRequest<{ reservations: any[] }>(`/partner/outlets/${resOutlet}/reservations`, {
            asDemoUser: 'u_partner_1',
          }).catch(() => ({ reservations: [] }))
        : { reservations: [] };
      setOutlets(outRes);
      setOrders(ordRes);
      setReservations(resData.reservations);
      setConnections(connRes);
    } catch (e: any) {
      if (!silent) Alert.alert(t(locale, 'partnerLoadError'), e.message);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [selectedOutletId, sourceFilter, locale]);

  useEffect(() => {
    load();
    const timer = setInterval(() => load(true), 6000);
    return () => clearInterval(timer);
  }, [load]);

  const currentOutlet = outlets.find((o) => o.id === selectedOutletId);
  const activeOrders = orders.filter((o) => ['SUBMITTED', 'ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP'].includes(o.orderState));
  const filteredOrders = useMemo(
    () => (orderFilter === 'ALL' ? orders : orders.filter((o) => o.orderState === orderFilter)),
    [orders, orderFilter],
  );

  const toggleOutletOpen = async () => {
    if (!currentOutlet) return;
    await apiRequest(`/partner/outlets/${currentOutlet.id}/availability`, {
      method: 'POST',
      asDemoUser: 'u_partner_1',
      body: { isOpen: !currentOutlet.isOpen },
    });
    load();
  };

  const orderAction = async (orderId: string, action: 'accept' | 'reject' | 'start-preparation' | 'ready' | 'dispatch' | 'deliver') => {
    try {
      await apiRequest(`/partner/orders/${orderId}/${action}`, {
        method: 'POST',
        asDemoUser: 'u_partner_1',
        body: {},
      });
      load();
    } catch (e: any) {
      Alert.alert(t(locale, 'transitionRejected'), e.message);
    }
  };

  const reservationStatus = async (resId: string, status: string) => {
    try {
      await apiRequest(`/partner/reservations/${resId}/status`, {
        method: 'POST',
        asDemoUser: 'u_partner_1',
        body: { status },
      });
      load();
    } catch (e: any) {
      Alert.alert(t(locale, 'bookingError'), e.message);
    }
  };

  const syncConnector = async (connId: string) => {
    try {
      const res = await apiRequest<{ syncedItems: number }>(`/partner/integrations/connections/${connId}/sync`, {
        method: 'POST',
        asDemoUser: 'u_partner_1',
      });
      Alert.alert(t(locale, 'syncCompleteTitle'), t(locale, 'syncCompleteBody', { count: res.syncedItems }));
      load();
    } catch (e: any) {
      Alert.alert(t(locale, 'syncFailed'), e.message);
    }
  };

  return (
    <SafeAreaView style={s.safe}>
      <View style={s.head}>
        <Pressable onPress={() => safeGoBack(router, '/home')} style={s.back} accessibilityLabel="Go back">
          <Ionicons name="arrow-back" size={24} color={colors.ink} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={s.title}>{t(locale, 'partnerTitle')}</Text>
          <Text style={s.sub}>{t(locale, 'partnerSubtitle')}</Text>
        </View>
        {currentOutlet && (
          <Pressable onPress={toggleOutletOpen}>
            <StatusBadge
              label={currentOutlet.isOpen ? t(locale, 'statusOpen') : t(locale, 'statusPaused')}
              tone={currentOutlet.isOpen ? 'success' : 'error'}
            />
          </Pressable>
        )}
        <Pressable
          onPress={async () => {
            await logout();
            router.replace('/login');
          }}
          style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, backgroundColor: '#FEE2E2' }}
          accessibilityLabel="Log out"
        >
          <Ionicons name="log-out-outline" size={18} color="#B91C1C" />
        </Pressable>
      </View>

      {/* Outlet Switcher */}
      <View style={s.outletWrap}>
        <ScrollView
          horizontal
          nestedScrollEnabled
          showsHorizontalScrollIndicator={false}
          style={s.outletScroll}
          contentContainerStyle={s.outletBar}
        >
          <Pressable
            style={[s.chip, selectedOutletId === 'ALL' && s.chipActive]}
            onPress={() => setSelectedOutletId('ALL')}
          >
            <Text numberOfLines={1} style={[s.chipTxt, selectedOutletId === 'ALL' && { color: '#fff' }]}>
              All Restaurants ({outlets.length})
            </Text>
          </Pressable>
          {outlets.map((o) => (
            <Pressable
              key={o.id}
              style={[s.chip, selectedOutletId === o.id && s.chipActive]}
              onPress={() => setSelectedOutletId(o.id)}
            >
              <Text numberOfLines={1} style={[s.chipTxt, selectedOutletId === o.id && { color: '#fff' }]}>{o.name}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>

      {/* Tabs */}
      <View style={s.tabs}>
        {(
          [
            ['orders', t(locale, 'partnerOrdersTab', { count: orders.length })],
            ['reservations', t(locale, 'partnerTablesTab', { count: reservations.length })],
            ['connectors', t(locale, 'partnerPosTab', { count: connections.length })],
          ] as const
        ).map(([k, l]) => (
          <Pressable key={k} style={[s.tab, tab === k && s.tabActive]} onPress={() => setTab(k)}>
            <Text style={[s.tabTxt, tab === k && { color: '#fff' }]}>{l}</Text>
          </Pressable>
        ))}
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={s.body}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={colors.primary} />}
      >
        {tab === 'orders' && (
          <>
            <View style={s.queueHero}>
              <View style={s.queueHeroCopy}>
                <Text style={s.queueEyebrow}>KITCHEN QUEUE</Text>
                <Text style={s.queueTitle}>{activeOrders.length} active {activeOrders.length === 1 ? 'order' : 'orders'}</Text>
                <Text style={s.queueSub}>Review, prepare and hand off orders from one place.</Text>
              </View>
              <View style={s.queueIcon}><Ionicons name="flame" size={25} color={colors.primary} /></View>
            </View>

            <View style={s.orderStats}>
              <OrderStat label="New" value={orders.filter((o) => o.orderState === 'SUBMITTED').length} tone="new" />
              <OrderStat label="Preparing" value={orders.filter((o) => o.orderState === 'PREPARING').length} tone="prep" />
              <OrderStat label="Ready" value={orders.filter((o) => o.orderState === 'READY_FOR_PICKUP').length} tone="ready" />
            </View>

            <ScrollView horizontal nestedScrollEnabled showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={s.filterBar}>
              {([
                ['ALL', 'All Sources'], ['RASVIYO_MOBILE', 'Mobile App'], ['RASVIYO_WEB', 'Web Portal'], ['WEBSITE', 'Website'], ['POS', 'POS'], ['QR_MENU', 'QR Menu'],
              ] as const).map(([key, label]) => (
                <Pressable key={key} style={[s.filterChip, sourceFilter === key && s.filterChipActive]} onPress={() => setSourceFilter(key)}>
                  <Text style={[s.filterChipText, sourceFilter === key && s.filterChipTextActive]}>{label}</Text>
                </Pressable>
              ))}
            </ScrollView>

            <ScrollView horizontal nestedScrollEnabled showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={s.filterBar}>
              {([
                ['ALL', 'All orders'], ['SUBMITTED', 'New'], ['ACCEPTED', 'Accepted'], ['PREPARING', 'Preparing'], ['READY_FOR_PICKUP', 'Ready'],
              ] as const).map(([key, label]) => (
                <Pressable key={key} style={[s.filterChip, orderFilter === key && s.filterChipActive]} onPress={() => setOrderFilter(key)}>
                  <Text style={[s.filterChipText, orderFilter === key && s.filterChipTextActive]}>{label}</Text>
                </Pressable>
              ))}
            </ScrollView>

            {orders.length === 0 ? (
              <View style={s.emptyCard}>
                <View style={s.emptyIcon}><Ionicons name="receipt-outline" size={27} color={colors.primary} /></View>
                <Text style={s.emptyTitle}>No orders yet</Text>
                <Text style={s.empty}>{t(locale, 'noOutletOrders')}</Text>
                <Text style={s.emptyHint}>New orders will appear here automatically.</Text>
              </View>
            ) : filteredOrders.length === 0 ? (
              <View style={s.emptyCard}><Text style={s.emptyTitle}>No matching orders</Text><Text style={s.empty}>Try another status filter.</Text></View>
            ) : filteredOrders.map((o) => {
              const nextAction =
                o.orderState === 'SUBMITTED'
                  ? 'accept'
                  : o.orderState === 'ACCEPTED'
                    ? 'start-preparation'
                    : o.orderState === 'PREPARING'
                      ? 'ready'
                      : o.orderState === 'READY_FOR_PICKUP'
                        ? 'dispatch'
                        : o.orderState === 'PICKED_UP'
                          ? 'deliver'
                          : null;
              const nextLabel =
                nextAction === 'start-preparation'
                  ? t(locale, 'startPreparing')
                  : nextAction === 'ready'
                    ? t(locale, 'markReadyForPickup')
                    : nextAction === 'dispatch'
                      ? 'Out for Delivery'
                      : 'Mark Delivered';
              return (
                <View key={o.id} style={s.orderCard}>
                  <View style={s.orderHeader}>
                    <View>
                      <Text style={s.orderRef}>{o.publicRef}{o.outletName ? ` · ${o.outletName}` : ''}</Text>
                      <Text style={s.orderTime}>{o.createdAt ? new Date(o.createdAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : 'Just now'}</Text>
                    </View>
                    <StatusBadge label={formatOrderStatus(o.orderState, locale)} tone={o.orderState === 'DELIVERED' || o.orderState === 'READY_FOR_PICKUP' ? 'success' : o.orderState === 'SUBMITTED' ? 'warning' : 'primary'} />
                  </View>
                  <View style={s.orderDivider} />
                  <View style={s.itemList}>{o.lines.map((line: any) => (
                    <View key={`${o.id}-${line.itemId ?? line.name}`} style={s.itemRow}>
                      <View style={s.qtyBubble}><Text style={s.qtyText}>{line.quantity}</Text></View>
                      <Text style={s.itemName} numberOfLines={2}>{line.name}</Text>
                      <Text style={s.itemPrice}>{formatINR(line.lineTotalMinor ?? line.unitPriceMinor * line.quantity)}</Text>
                    </View>
                  ))}</View>
                  <View style={s.orderMetaRow}><Text style={s.metaPill}>{o.fulfillmentMode === 'PICKUP' ? 'Pickup' : 'Delivery'}</Text><Text style={s.metaPill}>{o.paymentMethod} · {o.paymentState}</Text><Text style={s.total}>{formatINR(o.totalMinor)}</Text></View>
                  {o.fulfillmentMode !== 'PICKUP' && ['ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP', 'PICKED_UP'].includes(o.orderState) && (
                    <Text style={s.pickupCode}>
                      {o.assignedRiderName ? `🛵 Rider Assigned: ${o.assignedRiderName}` : '⏳ Waiting for Rider to accept...'}
                    </Text>
                  )}
                  {o.pickupCode && <Text style={s.pickupCode}>Pickup code <Text style={s.pickupCodeValue}>{o.pickupCode}</Text></Text>}
                  {o.orderState === 'SUBMITTED' ? (
                    <View style={s.btnRow}><View style={{ flex: 1 }}><PrimaryButton label={t(locale, 'accept')} onPress={() => orderAction(o.id, 'accept')} /></View><Pressable style={s.rejectButton} onPress={() => orderAction(o.id, 'reject')}><Text style={s.rejectText}>{t(locale, 'reject')}</Text></Pressable></View>
                  ) : nextAction ? (
                    <View style={s.actionButton}><PrimaryButton label={nextLabel} onPress={() => orderAction(o.id, nextAction)} /></View>
                  ) : (
                    <View style={s.completedRow}><Ionicons name="checkmark-circle" size={17} color={colors.success} /><Text style={s.completedText}>{o.orderState === 'DELIVERED' ? 'Delivered' : 'Completed'}</Text></View>
                  )}
                </View>
              );
            })}
          </>
        )}

        {tab === 'reservations' &&
          (reservations.length === 0 ? (
            <Text style={s.empty}>{t(locale, 'noOutletReservations')}</Text>
          ) : (
            reservations.map((r) => (
              <View key={r.id} style={s.card}>
                <View style={s.row}>
                  <Text style={s.cardTitle}>
                    {r.guestName} · {t(locale, 'guestsCount', { count: r.partySize })}
                  </Text>
                  <StatusBadge label={formatReservationStatus(r.status, locale)} tone="primary" />
                </View>
                <Text style={s.sub}>
                  {r.publicRef} · {r.date} · {r.slotLabel}
                </Text>
                <View style={s.btnRow}>
                  {r.status === 'CONFIRMATION_PENDING' && (
                    <View style={{ flex: 1 }}>
                      <PrimaryButton label={t(locale, 'confirm')} onPress={() => reservationStatus(r.id, 'CONFIRMED')} />
                    </View>
                  )}
                  {r.status === 'CONFIRMED' && (
                    <View style={{ flex: 1 }}>
                      <PrimaryButton label={t(locale, 'markSeated')} onPress={() => reservationStatus(r.id, 'SEATED')} />
                    </View>
                  )}
                  {r.status === 'SEATED' && (
                    <View style={{ flex: 1 }}>
                      <PrimaryButton label={t(locale, 'complete')} onPress={() => reservationStatus(r.id, 'COMPLETED')} />
                    </View>
                  )}
                </View>
              </View>
            ))
          ))}

        {tab === 'connectors' &&
          connections.map((c) => (
            <View key={c.id} style={s.card}>
              <View style={s.row}>
                <Text style={s.cardTitle}>{c.providerName}</Text>
                <StatusBadge label={c.status} tone={c.status === 'ACTIVE' ? 'success' : 'warning'} />
              </View>
              <Text style={s.sub}>
                {c.outletName} · {c.connectorClass} · Host: {c.endpointHost}
              </Text>
              <Text style={s.sub}>{t(locale, 'capabilitiesLabel', { caps: c.capabilities.join(', ') })}</Text>
              <View style={{ marginTop: 10 }}>
                <PrimaryButton label={t(locale, 'runCatalogSync')} variant="secondary" onPress={() => syncConnector(c.id)} />
              </View>
            </View>
          ))}
      </ScrollView>
    </SafeAreaView>
  );
}

function OrderStat({ label, value, tone }: { label: string; value: number; tone: 'new' | 'prep' | 'ready' }) {
  const tint = tone === 'new' ? colors.warning : tone === 'prep' ? colors.primary : colors.success;
  return (
    <View style={s.statCard}>
      <Text style={[s.statValue, { color: tint }]}>{value}</Text>
      <Text style={s.statLabel}>{label}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.canvas },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
  back: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 22, fontWeight: '800', color: colors.ink },
  sub: { fontSize: 12, color: colors.inkSecondary, marginTop: 3 },
  outletWrap: { height: 48, flexGrow: 0, flexShrink: 0, marginBottom: 8, justifyContent: 'center' },
  outletScroll: { flexGrow: 0, flexShrink: 0, height: 48, maxHeight: 48 },
  outletBar: { paddingHorizontal: 16, gap: 8, alignItems: 'center', height: 48 },
  chip: {
    height: 36,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
  },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipTxt: { fontSize: 12, fontWeight: '700', color: colors.inkSecondary },
  tabs: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, marginBottom: 8 },
  tab: {
    flex: 1,
    minWidth: 0,
    paddingHorizontal: 4,
    paddingVertical: 10,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
  },
  tabActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  tabTxt: { fontSize: 11, fontWeight: '700', color: colors.inkSecondary, textAlign: 'center' },
  body: { padding: 16, gap: 12, paddingBottom: 40 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.line,
  },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  cardTitle: { fontSize: 16, fontWeight: '800', color: colors.ink, flex: 1 },
  btnRow: { flexDirection: 'row', gap: 10, marginTop: 12 },
  empty: { textAlign: 'center', color: colors.inkSecondary, marginTop: 28, fontSize: 14 },
  queueHero: { backgroundColor: colors.primarySoft, borderRadius: radius.lg, padding: 16, flexDirection: 'row', alignItems: 'center', marginBottom: 2 },
  queueHeroCopy: { flex: 1 },
  queueEyebrow: { fontSize: 11, letterSpacing: 1, fontWeight: '800', color: colors.primary },
  queueTitle: { fontSize: 20, fontWeight: '800', color: colors.ink, marginTop: 3 },
  queueSub: { fontSize: 12, lineHeight: 17, color: colors.inkSecondary, marginTop: 3 },
  queueIcon: { width: 48, height: 48, borderRadius: 16, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  orderStats: { flexDirection: 'row', gap: 8 },
  statCard: { flex: 1, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, paddingVertical: 10, paddingHorizontal: 12 },
  statValue: { fontSize: 21, fontWeight: '800' },
  statLabel: { fontSize: 11, color: colors.inkSecondary, marginTop: 2, fontWeight: '600' },
  filterBar: { gap: 8, paddingVertical: 4 },
  filterChip: { paddingHorizontal: 13, paddingVertical: 8, borderRadius: radius.pill, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  filterChipActive: { backgroundColor: colors.ink, borderColor: colors.ink },
  filterChipText: { fontSize: 12, fontWeight: '700', color: colors.inkSecondary },
  filterChipTextActive: { color: '#FFFFFF' },
  orderCard: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: 16, borderWidth: 1, borderColor: colors.line, shadowColor: '#18201D', shadowOpacity: 0.04, shadowRadius: 8, elevation: 1 },
  orderHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  orderRef: { fontSize: 17, fontWeight: '800', color: colors.ink },
  orderTime: { fontSize: 11, color: colors.inkMuted, marginTop: 3 },
  orderDivider: { height: 1, backgroundColor: colors.divider, marginVertical: 12 },
  itemList: { gap: 10 },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  qtyBubble: { width: 26, height: 26, borderRadius: 8, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  qtyText: { color: colors.primary, fontSize: 12, fontWeight: '800' },
  itemName: { flex: 1, color: colors.ink, fontSize: 14, fontWeight: '600' },
  itemPrice: { color: colors.inkSecondary, fontSize: 13, fontWeight: '600' },
  orderMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 14 },
  metaPill: { backgroundColor: colors.surfaceSecondary, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 5, color: colors.inkSecondary, fontSize: 10, fontWeight: '700' },
  total: { marginLeft: 'auto', color: colors.ink, fontSize: 16, fontWeight: '800' },
  pickupCode: { color: colors.inkSecondary, fontSize: 12, marginTop: 10 },
  pickupCodeValue: { color: colors.primary, fontWeight: '800', letterSpacing: 1 },
  actionButton: { marginTop: 13 },
  rejectButton: { minHeight: 48, paddingHorizontal: 16, borderRadius: radius.md, backgroundColor: colors.errorSoft, alignItems: 'center', justifyContent: 'center' },
  rejectText: { color: colors.error, fontSize: 14, fontWeight: '800' },
  completedRow: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 13, paddingVertical: 7 },
  completedText: { color: colors.success, fontSize: 13, fontWeight: '700' },
  emptyCard: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: radius.lg, padding: 24, alignItems: 'center' },
  emptyIcon: { width: 56, height: 56, borderRadius: 18, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  emptyTitle: { color: colors.ink, fontSize: 16, fontWeight: '800', textAlign: 'center' },
  emptyHint: { color: colors.inkMuted, fontSize: 12, marginTop: 6, textAlign: 'center' },
});
