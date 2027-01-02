import Feather from '@expo/vector-icons/Feather';
import { useEffect, useRef } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import MapView, { Callout, Marker } from 'react-native-maps';

import type { Point } from '@/components/search/filters';
import { stillWaitingForPosition } from '@/components/search/map';
import type { PositionStatus } from '@/components/search/useUserPosition';
import { minTouchTarget, useTheme } from '@/lib/theme';

import { jobsWithPosition, regionForJobs, type DayJob, type DayMapTexts } from './day-map';

// The map of "Ma journée": one numbered pin per job that has a position, in the order of the day. It is
// built like the map of the search (components/search/ProviderMap.tsx, #104): the same map settings and
// helpers, the theme of the app, and "Ma position" only when the provider asks for it. Tapping a pin
// shows the time, the client and the address; tapping that card opens the directions. The numbered list
// under the map shows the same jobs, for screen readers and for the jobs without a position.
export function DayJobsMap({
  jobs,
  texts,
  position,
  onDirections,
}: Readonly<{
  jobs: readonly DayJob[];
  texts: DayMapTexts;
  position: Readonly<{ status: PositionStatus; point: Point | null; request: () => Promise<void> }>;
  onDirections: (job: DayJob) => void;
}>) {
  const { colors, typography, spacing, radius, isDark } = useTheme();
  const mapRef = useRef<MapView>(null);
  const waiting = useRef(false);
  const { point } = position;
  const own = point === null ? null : { latitude: point.lat, longitude: point.lng };

  // A refused permission or a position that can not be read: stop waiting (same rule as the search).
  useEffect(() => {
    waiting.current = stillWaitingForPosition(waiting.current, position.status);
  }, [position.status]);

  // "Ma position" was tapped: when the position arrives, the map shows it with every pin.
  useEffect(() => {
    if (!waiting.current || point === null) return;
    waiting.current = false;
    mapRef.current?.animateToRegion(
      regionForJobs(jobs, { latitude: point.lat, longitude: point.lng }),
      500,
    );
  }, [point, jobs]);

  const showMe = () => {
    if (own === null) waiting.current = true;
    else mapRef.current?.animateToRegion(regionForJobs(jobs, own), 500);
    void position.request();
  };
  const locating = position.status === 'loading';

  return (
    <View
      style={{
        height: 320,
        borderRadius: radius.categoryCard,
        overflow: 'hidden',
        backgroundColor: colors.surfaceAlt,
      }}
    >
      <MapView
        ref={mapRef}
        style={{ flex: 1 }}
        initialRegion={regionForJobs(jobs)}
        showsUserLocation={position.status === 'ready'}
        showsMyLocationButton={false}
        accessibilityLabel={texts.mapLabel}
        userInterfaceStyle={isDark ? 'dark' : 'light'}
      >
        {jobsWithPosition(jobs).map((job) => (
          <Marker
            key={job.id}
            coordinate={job.position}
            anchor={{ x: 0.5, y: 0.5 }}
            accessibilityLabel={texts.pinLabel(job)}
          >
            <View
              style={{
                width: minTouchTarget,
                height: minTouchTarget,
                borderRadius: radius.full,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: job.status === 'IN_PROGRESS' ? colors.accent : colors.primary,
                borderWidth: 3,
                borderColor: colors.surface,
              }}
            >
              <Text
                style={[
                  typography.bodyStrong,
                  { color: job.status === 'IN_PROGRESS' ? colors.onAccent : colors.onPrimary },
                ]}
              >
                {job.number}
              </Text>
            </View>
            {/* The whole card is the button: a touchable inside a callout gets no touches on Android. */}
            <Callout
              tooltip
              onPress={() => onDirections(job)}
              accessibilityLabel={texts.directionsLabel(job)}
            >
              <View
                style={{
                  minWidth: 200,
                  maxWidth: 260,
                  gap: spacing.xs,
                  padding: spacing.md,
                  borderRadius: radius.thumbnail,
                  backgroundColor: colors.surface,
                  borderWidth: 1,
                  borderColor: colors.line,
                }}
              >
                <Text style={[typography.bodyStrong, { color: colors.text }]}>
                  {`${job.number}. ${job.time}`}
                </Text>
                <Text numberOfLines={2} style={[typography.body, { color: colors.text }]}>
                  {job.clientName}
                </Text>
                <Text numberOfLines={3} style={[typography.small, { color: colors.textMuted }]}>
                  {job.address ?? texts.noAddress}
                </Text>
                <View
                  style={{
                    marginTop: spacing.xs,
                    minHeight: minTouchTarget,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderRadius: radius.full,
                    backgroundColor: colors.primary,
                    paddingHorizontal: spacing.lg,
                  }}
                >
                  <Text style={[typography.small, { color: colors.onPrimary }]}>
                    {texts.directions}
                  </Text>
                </View>
              </View>
            </Callout>
          </Marker>
        ))}
      </MapView>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={locating ? texts.locating : texts.myPosition}
        accessibilityState={{ busy: locating }}
        onPress={showMe}
        style={{
          position: 'absolute',
          top: spacing.md,
          end: spacing.md,
          minHeight: minTouchTarget,
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
          paddingHorizontal: spacing.lg,
          borderRadius: radius.full,
          backgroundColor: colors.surface,
          borderWidth: 1,
          borderColor: colors.line,
        }}
      >
        {locating ? (
          <ActivityIndicator color={colors.primary} />
        ) : (
          <Feather name="crosshair" size={20} color={colors.primary} />
        )}
        <Text style={[typography.small, { color: colors.text }]}>
          {locating ? texts.locating : texts.myPosition}
        </Text>
      </Pressable>
    </View>
  );
}
