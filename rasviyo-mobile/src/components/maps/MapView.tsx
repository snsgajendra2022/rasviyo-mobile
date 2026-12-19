import { Bike, MapPin, Navigation, Store } from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/common/AppText';
import { colors, radius, spacing } from '@/theme';

export interface MapViewProps {
  mode: 'pin-select' | 'tracking';
  restaurantLabel?: string;
  customerLabel?: string;
  riderLabel?: string;
  liveCoordinatesAvailable?: boolean;
  isSimulated?: boolean;
  pinCoords?: { lat: number; lng: number };
  onAdjustPin?: () => void;
  height?: number;
}

/**
 * Cross-platform MapView component (Specification Sections 18 & 20)
 * Clearly labels simulated map views in demonstration mode and never invents live rider coordinates
 * when backend telemetry is unavailable.
 */
export function MapView({
  mode,
  restaurantLabel = 'Restaurant Kitchen',
  customerLabel = 'Delivery Destination',
  riderLabel,
  liveCoordinatesAvailable = false,
  isSimulated = true,
  pinCoords,
  onAdjustPin,
  height = 200,
}: MapViewProps) {
  return (
    <View style={[styles.container, { height }]}>
      {/* Clean map grid background */}
      <View style={styles.gridRoadH} />
      <View style={styles.gridRoadV} />
      <View style={styles.gridRoadDiag} />

      {isSimulated ? (
        <View style={styles.simPill}>
          <AppText variant="statusBadge" color={colors.warning}>
            {liveCoordinatesAvailable ? 'Demo Map Preview' : 'Status-Only View (No Live GPS)'}
          </AppText>
        </View>
      ) : null}

      {mode === 'pin-select' ? (
        <View style={styles.centerPin}>
          <View style={styles.pinBadge}>
            <MapPin size={22} color={colors.white} />
          </View>
          <AppText variant="supporting" color={colors.primaryText} style={styles.coordTag}>
            {pinCoords
              ? `${pinCoords.lat.toFixed(4)}° N, ${pinCoords.lng.toFixed(4)}° E`
              : '26.2124° N, 78.1772° E · City Centre, Gwalior'}
          </AppText>
          {onAdjustPin ? (
            <Pressable onPress={onAdjustPin} style={styles.recenterBtn}>
              <Navigation size={13} color={colors.primary} />
              <AppText variant="statusBadge" color={colors.primary}>
                Move Pin Slightly
              </AppText>
            </Pressable>
          ) : null}
        </View>
      ) : (
        <View style={styles.trackingStage}>
          <View style={styles.nodeLeft}>
            <View style={[styles.marker, { backgroundColor: colors.success }]}>
              <Store size={15} color={colors.white} />
            </View>
            <AppText variant="statusBadge" color={colors.primaryText} numberOfLines={1}>
              {restaurantLabel}
            </AppText>
          </View>

          <View style={styles.routeTrack}>
            <View style={styles.routeDashed} />
            {liveCoordinatesAvailable && riderLabel ? (
              <View style={styles.riderChip}>
                <Bike size={15} color={colors.white} />
              </View>
            ) : null}
          </View>

          <View style={styles.nodeRight}>
            <View style={[styles.marker, { backgroundColor: colors.primary }]}>
              <MapPin size={15} color={colors.white} />
            </View>
            <AppText variant="statusBadge" color={colors.primaryText} numberOfLines={1}>
              {customerLabel}
            </AppText>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    borderRadius: radius.lg,
    backgroundColor: '#F3EFE9',
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    justifyContent: 'center',
    position: 'relative',
  },
  gridRoadH: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: '48%',
    height: 14,
    backgroundColor: 'rgba(255,255,255,0.8)',
  },
  gridRoadV: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: '36%',
    width: 12,
    backgroundColor: 'rgba(255,255,255,0.72)',
  },
  gridRoadDiag: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    right: '24%',
    width: 8,
    backgroundColor: 'rgba(255,255,255,0.55)',
  },
  simPill: {
    position: 'absolute',
    top: spacing.xs + 2,
    left: spacing.xs + 2,
    backgroundColor: colors.warningBackground,
    borderWidth: 1,
    borderColor: '#FDE68A',
    paddingHorizontal: spacing.xs + 2,
    paddingVertical: 3,
    borderRadius: radius.pill,
  },
  centerPin: { alignItems: 'center', gap: 6 },
  pinBadge: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: colors.white,
  },
  coordTag: {
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    fontWeight: '600',
  },
  recenterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.primaryLight,
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
    borderRadius: radius.pill,
  },
  trackingStage: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    gap: spacing.xs,
  },
  nodeLeft: { alignItems: 'center', maxWidth: 96, gap: 4 },
  nodeRight: { alignItems: 'center', maxWidth: 96, gap: 4 },
  marker: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.white,
  },
  routeTrack: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    height: 38,
  },
  routeDashed: {
    width: '100%',
    borderTopWidth: 3,
    borderStyle: 'dashed',
    borderColor: colors.primary,
  },
  riderChip: {
    position: 'absolute',
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.primaryText,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2.5,
    borderColor: colors.primary,
  },
});
