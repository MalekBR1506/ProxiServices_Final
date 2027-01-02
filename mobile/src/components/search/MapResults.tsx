import type { ReactElement } from 'react';
import { ActivityIndicator, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTabBarClearance } from '@/components/navigation/FloatingTabBar';
import { Button, Card } from '@/components/ui';
import { pluralForm, type AppLocale } from '@/lib/locale';
import { useTheme } from '@/lib/theme';

import type { Point } from './filters';
import { nearMeMessage, toMarkers, withoutPosition } from './map';
import { ProviderMap } from './ProviderMap';
import type { ScreenStrings } from './screen-strings';
import type { ProviderListItem } from './types';
import type { useUserPosition } from './useUserPosition';

// The "Carte" view of the search: the header (field, chips, toggle) on top, then the map with the
// providers of the current search. The markers come from the same list as the "Liste" view, so they
// always match the filters. The messages (loading, error, nothing found) are shown on the map's place.
export function MapResults({
  header,
  items,
  total,
  error,
  loading,
  loadingMore,
  loadMoreFailed,
  locale,
  text,
  onRetry,
  position,
  radiusKm,
  pin,
  onPickPoint,
  onRetryMore,
  onOpenProvider,
}: Readonly<{
  header: ReactElement;
  items: readonly ProviderListItem[] | null;
  total: number;
  error: boolean;
  loading: boolean;
  loadingMore: boolean;
  loadMoreFailed: boolean;
  locale: AppLocale;
  text: ScreenStrings;
  position: ReturnType<typeof useUserPosition>;
  radiusKm: number | null;
  pin: Point | null;
  onPickPoint: (point: Point) => void;
  onRetry: () => void;
  onRetryMore: () => void;
  onOpenProvider: (id: string) => void;
}>) {
  const { colors, typography, spacing, radius, search } = useTheme();
  const insets = useSafeAreaInsets();
  const clearance = useTabBarClearance();
  const { height } = useWindowDimensions();

  const markers = toMarkers(items ?? []);
  const missing = withoutPosition(items ?? [], markers);
  const countText = text.count[pluralForm(total, locale)].replace('{n}', String(total));
  const caption =
    text.map.onMap.replace('{count}', countText) +
    (missing > 0 ? ` (${text.map.missing.replace('{n}', String(missing))})` : '');

  const nearMessage = nearMeMessage(position.status, text);

  let body: ReactElement;
  if (error && (items === null || items.length === 0)) {
    body = (
      <Card style={{ gap: search.screen.messageGap }}>
        <Text accessibilityLiveRegion="polite" style={[typography.body, { color: colors.error }]}>
          {text.error}
        </Text>
        <Button variant="primary" size="sm" label={text.retry} onPress={onRetry} />
      </Card>
    );
  } else if (items === null || loading) {
    body = (
      <View
        accessible
        accessibilityLabel={text.loading}
        accessibilityState={{ busy: true }}
        style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}
      >
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  } else {
    body = (
      <View style={{ flex: 1, gap: spacing.sm }}>
        <View style={{ flex: 1 }}>
          <ProviderMap
            markers={markers}
            locale={locale}
            text={text}
            position={position}
            radiusKm={radiusKm}
            pin={pin}
            onPickPoint={onPickPoint}
            onOpenProvider={onOpenProvider}
          />
          {items.length === 0 ? (
            <View
              pointerEvents="none"
              accessibilityLiveRegion="polite"
              style={{
                position: 'absolute',
                top: spacing.md,
                start: spacing.md,
                end: spacing.md,
                padding: spacing.md,
                borderRadius: radius.thumbnail,
                backgroundColor: colors.surface,
              }}
            >
              <Text style={[typography.bodyStrong, { color: colors.text, textAlign: 'center' }]}>
                {text.emptyTitle}
              </Text>
            </View>
          ) : null}
        </View>
        {nearMessage === null ? null : (
          <Text
            accessibilityLiveRegion="polite"
            style={[typography.small, { color: colors.textMuted }]}
          >
            {nearMessage}
          </Text>
        )}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Text
            accessibilityLiveRegion="polite"
            style={[typography.small, { color: colors.textMuted, flexShrink: 1 }]}
          >
            {caption}
          </Text>
          {loadingMore ? (
            <ActivityIndicator color={colors.primary} accessibilityLabel={text.loadingMore} />
          ) : null}
          {loadMoreFailed ? (
            <Button variant="primary" size="sm" label={text.retry} onPress={onRetryMore} />
          ) : null}
        </View>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView
        style={{ flexGrow: 0, maxHeight: Math.round(height * 0.5) }}
        contentContainerStyle={{
          paddingTop: insets.top + spacing.xl,
          paddingHorizontal: spacing.page,
        }}
        keyboardShouldPersistTaps="handled"
      >
        {header}
      </ScrollView>
      <View
        style={{
          flex: 1,
          marginHorizontal: spacing.page,
          marginTop: spacing.md,
          marginBottom: clearance,
        }}
      >
        {body}
      </View>
    </View>
  );
}
