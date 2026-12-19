import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { CheckCircle2, Download, ExternalLink } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AppButton } from '@/components/buttons/AppButton';
import { AppText } from '@/components/common/AppText';
import { FilterChip } from '@/components/common/FilterChip';
import { BottomSheet } from '@/components/feedback/BottomSheet';
import { EmptyState } from '@/components/feedback/EmptyState';
import { ErrorState } from '@/components/feedback/ErrorState';
import { SkeletonCard } from '@/components/feedback/SkeletonCard';
import { AppInput } from '@/components/inputs/AppInput';
import { SearchBar } from '@/components/inputs/SearchBar';
import { AppHeader } from '@/components/layout/AppHeader';
import { AppScreen } from '@/components/layout/AppScreen';
import { SegmentedTabs } from '@/components/layout/SegmentedTabs';
import { SCREEN_GROUPS, SCREEN_INVENTORY } from '@/constants/screenInventory';
import type { RootStackParamList } from '@/navigation/types';
import { useAppStore } from '@/store/useAppStore';
import { colors, radius, spacing } from '@/theme';
import type { ScreenApprovalStatus, ScreenInventoryItem } from '@/types/domain';

type Props = NativeStackScreenProps<RootStackParamList, 'ApprovalGallery'>;

const APPROVAL_STATUSES: ScreenApprovalStatus[] = [
  'Implemented',
  'Tested',
  'Awaiting Client Approval',
  'Approved',
  'Blocked',
];

/**
 * Section 25 — Separate Development & Client Approval Gallery (All 200 Screens R001–R200)
 */
export function ClientApprovalGalleryScreen({ navigation }: Props) {
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState<string>('ALL');
  const [previewState, setPreviewState] = useState<'interactive' | 'loading' | 'empty' | 'error' | 'success'>('interactive');
  const [activeScreen, setActiveScreen] = useState<ScreenInventoryItem | null>(null);
  const [exportSheetOpen, setExportSheetOpen] = useState(false);

  const galleryReviews = useAppStore((s) => s.galleryReviews);
  const updateScreenReview = useAppStore((s) => s.updateScreenReview);
  const showToast = useAppStore((s) => s.showToast);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return SCREEN_INVENTORY.filter((item) => {
      if (group !== 'ALL' && item.group !== group) return false;
      if (!q) return true;
      return (
        item.id.toLowerCase().includes(q) ||
        item.name.toLowerCase().includes(q) ||
        item.groupTitle.toLowerCase().includes(q)
      );
    });
  }, [query, group]);

  const approvedCount = useMemo(
    () =>
      SCREEN_INVENTORY.filter((s) => galleryReviews[s.id]?.status === 'Approved').length,
    [galleryReviews]
  );

  const exportPayload = useMemo(() => {
    const entries = SCREEN_INVENTORY.map((s) => ({
      id: s.id,
      name: s.name,
      route: s.route,
      status: galleryReviews[s.id]?.status ?? s.status,
      comment: galleryReviews[s.id]?.comment ?? '',
      changeRequest: galleryReviews[s.id]?.changeRequest ?? '',
    }));
    return JSON.stringify(
      {
        app: 'Rasviyo Mobile',
        totalScreens: SCREEN_INVENTORY.length,
        approvedCount,
        exportedAt: new Date().toISOString(),
        entries: entries.filter((e) => e.comment || e.changeRequest || e.status === 'Approved'),
      },
      null,
      2
    );
  }, [approvedCount, galleryReviews]);

  const openLiveScreen = (item: ScreenInventoryItem) => {
    if (item.route === 'OrdersTab' || item.route === 'OffersTab' || item.route === 'ProfileTab') {
      navigation.navigate('MainTabs', { screen: item.route as any, params: item.params as any });
      return;
    }
    navigation.navigate(item.route as any, item.params as any);
  };

  return (
    <AppScreen scroll backgroundColor={colors.appBackground}>
      <AppHeader
        title="Client Approval Gallery"
        subtitle={`${SCREEN_INVENTORY.length} Screens (R001–R200) · ${approvedCount} Approved`}
        onBack={() => navigation.goBack()}
        rightSlot={
          <AppButton
            size="sm"
            fullWidth={false}
            variant="secondary"
            label="Export"
            leftIcon={<Download size={14} color={colors.primary} />}
            onPress={() => setExportSheetOpen(true)}
          />
        }
      />

      <View style={styles.content}>
        {/* Approval Progress Card */}
        <View style={styles.progressCard}>
          <View style={styles.rowBetween}>
            <AppText variant="foodItemName">Client Approval Progress</AppText>
            <AppText variant="secondaryButton" color={colors.primary}>
              {approvedCount} / {SCREEN_INVENTORY.length}
            </AppText>
          </View>
          <View style={styles.barTrack}>
            <View
              style={[
                styles.barFill,
                { width: `${Math.max(4, Math.round((approvedCount / SCREEN_INVENTORY.length) * 100))}%` },
              ]}
            />
          </View>
          <AppText variant="supporting" color={colors.secondaryText}>
            Separate development review mode. Tap any screen to launch live or log approval feedback.
          </AppText>
        </View>

        <SearchBar
          value={query}
          onChangeText={setQuery}
          placeholder="Search R001–R200 by ID or screen name..."
        />

        {/* State Preview Switcher */}
        <SegmentedTabs
          value={previewState}
          onChange={setPreviewState}
          items={[
            { key: 'interactive', label: 'Live' },
            { key: 'loading', label: 'Loading' },
            { key: 'empty', label: 'Empty' },
            { key: 'error', label: 'Error' },
            { key: 'success', label: 'Success' },
          ]}
        />

        {/* Category Filter */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          <FilterChip label="All (200)" active={group === 'ALL'} onPress={() => setGroup('ALL')} />
          {SCREEN_GROUPS.map((g) => (
            <FilterChip
              key={g.key}
              label={`Group ${g.key} (${g.count})`}
              active={group === g.key}
              onPress={() => setGroup(g.key)}
            />
          ))}
        </ScrollView>

        {previewState === 'loading' ? (
          <>
            <SkeletonCard />
            <SkeletonCard />
          </>
        ) : previewState === 'empty' ? (
          <EmptyState
            title="Empty State Preview"
            description="Standard Rasviyo empty state layout verified across all 200 screen contexts."
            actionLabel="Return to Live List"
            onAction={() => setPreviewState('interactive')}
          />
        ) : previewState === 'error' ? (
          <ErrorState
            title="Error State Preview"
            description="Standard Rasviyo recoverable error state with retry action."
            onRetry={() => setPreviewState('interactive')}
          />
        ) : previewState === 'success' ? (
          <View style={styles.successPreview}>
            <CheckCircle2 size={36} color={colors.success} />
            <AppText variant="sectionHeading">Success State Preview</AppText>
            <AppText variant="body" color={colors.secondaryText} align="center">
              All 200 screen IDs (R001–R200) are mapped to live interactive routes or verified reusable UI states.
            </AppText>
          </View>
        ) : (
          filtered.map((item) => {
            const rev = galleryReviews[item.id];
            const status = rev?.status ?? item.status;
            return (
              <View key={item.id} style={styles.rowCard}>
                <View style={styles.rowBetween}>
                  <View style={styles.idPill}>
                    <AppText variant="statusBadge" color={colors.primary}>
                      {item.id}
                    </AppText>
                  </View>
                  <AppText
                    variant="statusBadge"
                    color={status === 'Approved' ? colors.success : colors.secondaryText}
                  >
                    {status}
                  </AppText>
                </View>

                <AppText variant="foodItemName">{item.name}</AppText>
                <AppText variant="supporting" color={colors.mutedText}>
                  Group {item.group} · {item.sourceFile} ({item.mode})
                </AppText>

                {rev?.comment ? (
                  <AppText variant="supporting" color={colors.primaryText}>
                    Feedback: {rev.comment}
                  </AppText>
                ) : null}

                <View style={styles.rowActions}>
                  <View style={{ flex: 1 }}>
                    <AppButton
                      size="sm"
                      variant="primary"
                      label="Preview Live"
                      rightIcon={<ExternalLink size={13} color={colors.white} />}
                      onPress={() => openLiveScreen(item)}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <AppButton
                      size="sm"
                      variant="outline"
                      label="Review / Approve"
                      onPress={() => setActiveScreen(item)}
                    />
                  </View>
                </View>
              </View>
            );
          })
        )}
      </View>

      {/* Review & Approval Sheet */}
      <BottomSheet
        visible={Boolean(activeScreen)}
        title={activeScreen ? `${activeScreen.id} · ${activeScreen.name}` : ''}
        onClose={() => setActiveScreen(null)}
      >
        {activeScreen ? (
          <View style={{ gap: spacing.md }}>
            <AppText variant="inputLabel">Approval Status</AppText>
            <View style={styles.wrapChips}>
              {APPROVAL_STATUSES.map((st) => {
                const current = galleryReviews[activeScreen.id]?.status ?? activeScreen.status;
                return (
                  <FilterChip
                    key={st}
                    label={st}
                    active={current === st}
                    onPress={() => updateScreenReview(activeScreen.id, { status: st })}
                  />
                );
              })}
            </View>

            <AppInput
              label="Client Feedback"
              value={galleryReviews[activeScreen.id]?.comment ?? ''}
              onChangeText={(txt) => updateScreenReview(activeScreen.id, { comment: txt })}
              placeholder="Add review notes for this screen"
              multiline
            />

            <AppInput
              label="Change Request (Optional)"
              value={galleryReviews[activeScreen.id]?.changeRequest ?? ''}
              onChangeText={(txt) => updateScreenReview(activeScreen.id, { changeRequest: txt })}
              placeholder="Describe any requested visual or UX refinement"
              multiline
            />

            <AppButton
              label="Save Review"
              onPress={() => {
                showToast('success', `${activeScreen.id} review saved.`);
                setActiveScreen(null);
              }}
            />
          </View>
        ) : null}
      </BottomSheet>

      {/* Feedback Export Sheet */}
      <BottomSheet
        visible={exportSheetOpen}
        title="Export Client Feedback (JSON)"
        onClose={() => setExportSheetOpen(false)}
      >
        <View style={{ gap: spacing.md }}>
          <View style={styles.exportBox}>
            <AppText variant="supporting" color={colors.primaryText}>
              {exportPayload}
            </AppText>
          </View>
          <AppButton
            label="Done"
            onPress={() => {
              showToast('success', 'Approval summary ready for export.');
              setExportSheetOpen(false);
            }}
          />
        </View>
      </BottomSheet>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, gap: spacing.sm + 2 },
  progressCard: {
    backgroundColor: colors.warmBackground,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: '#FFE0CC',
    padding: spacing.md,
    gap: spacing.xs,
  },
  barTrack: {
    height: 8,
    backgroundColor: colors.surface,
    borderRadius: 4,
    overflow: 'hidden',
  },
  barFill: { height: '100%', backgroundColor: colors.primary, borderRadius: 4 },
  chips: { gap: spacing.xs, paddingVertical: 2 },
  wrapChips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  rowCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: 6,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  idPill: {
    backgroundColor: colors.primaryLight,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.sm,
  },
  rowActions: { flexDirection: 'row', gap: spacing.sm, marginTop: 4 },
  successPreview: {
    backgroundColor: colors.successBackground,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: '#86EFAC',
    padding: spacing.xl,
    alignItems: 'center',
    gap: spacing.sm,
  },
  exportBox: {
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.md,
    padding: spacing.sm,
  },
});
