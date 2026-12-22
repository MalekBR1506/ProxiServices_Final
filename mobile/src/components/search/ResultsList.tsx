import Feather from '@expo/vector-icons/Feather';
import type { ReactElement } from 'react';
import { ActivityIndicator, FlatList, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PulseBox } from '@/components/home/RailSection';
import { useTabBarClearance } from '@/components/navigation/FloatingTabBar';
import { useTabBarScroll } from '@/components/navigation/tab-bar-scroll';
import { Button, Card } from '@/components/ui';
import { pagePadding } from '@/lib/layout';
import type { AppLocale } from '@/lib/locale';
import { useTheme } from '@/lib/theme';

import { ProviderRow } from './ProviderRow';
import { resultsState } from './results-state';
import type { ScreenStrings } from './screen-strings';
import type { ProviderListItem } from './types';

// The whole page of the search screen is this FlatList: `header` (field, chips, toggle, count) is
// its header, the providers are its rows and `onEndReached` loads the next page. When there are no
// rows it shows, instead, the skeleton, the error card, "Aucun artisan trouvé" or `placeholder`
// (the map view) (proxiservice-screen, "Required states").
export function ResultsList({
  header,
  items,
  placeholder,
  error,
  loading,
  loadingMore,
  loadMoreFailed,
  locale,
  text,
  canReset,
  onRetry,
  onReset,
  onEndReached,
  onRetryMore,
}: Readonly<{
  header: ReactElement;
  items: readonly ProviderListItem[] | null;
  // Shown instead of the rows (the map view).
  placeholder: ReactElement | null;
  error: boolean;
  loading: boolean;
  loadingMore: boolean;
  loadMoreFailed: boolean;
  locale: AppLocale;
  text: ScreenStrings;
  canReset: boolean;
  onRetry: () => void;
  onReset: () => void;
  onEndReached: () => void;
  onRetryMore: () => void;
}>) {
  const { colors, typography, spacing, radius, search, screen: page } = useTheme();
  const { screen, row } = search;
  const insets = useSafeAreaInsets();
  const clearance = useTabBarClearance();
  const scrollProps = useTabBarScroll();
  const { width: windowWidth } = useWindowDimensions();

  const state = resultsState({ map: placeholder !== null, error, items, loading });
  const rows = state === 'rows' ? (items ?? []) : [];

  let empty: ReactElement | null = placeholder;
  if (state !== 'rows' && state !== 'placeholder') {
    if (state === 'error') {
      empty = (
        <Card style={{ gap: screen.messageGap, marginTop: spacing.lg }}>
          <Text accessibilityLiveRegion="polite" style={[typography.body, { color: colors.error }]}>
            {text.error}
          </Text>
          <Button variant="primary" size="sm" label={text.retry} onPress={onRetry} />
        </Card>
      );
    } else if (state === 'empty') {
      empty = (
        <View
          accessibilityLiveRegion="polite"
          style={{ alignItems: 'center', gap: screen.messageGap, padding: screen.messagePadding }}
        >
          <Feather name="search" size={screen.iconSize * 2} color={colors.textMuted} />
          <Text style={[typography.heading, { color: colors.text, textAlign: 'center' }]}>
            {text.emptyTitle}
          </Text>
          <Text style={[typography.body, { color: colors.textMuted, textAlign: 'center' }]}>
            {text.emptyText}
          </Text>
          {canReset ? (
            <Button variant="primary" size="sm" label={text.resetFilters} onPress={onReset} />
          ) : null}
        </View>
      );
    } else {
      empty = (
        <View
          accessible
          accessibilityLabel={text.loading}
          accessibilityState={{ busy: true }}
          style={{ marginTop: screen.listMarginTop }}
        >
          {Array.from({ length: screen.skeletonCount }, (_, index) => (
            <View
              key={index}
              style={{ flexDirection: 'row', gap: row.gap, paddingVertical: row.paddingVertical }}
            >
              <PulseBox
                width={row.photoWidth}
                height={row.photoHeight}
                borderRadius={row.photoRadius}
              />
              <View style={{ flex: 1, gap: spacing.sm, paddingTop: spacing.xs }}>
                {[160, 110, 200].map((width) => (
                  <PulseBox
                    key={width}
                    width={width}
                    height={screen.skeletonLineHeight}
                    borderRadius={radius.thumbnail / 2}
                  />
                ))}
              </View>
            </View>
          ))}
        </View>
      );
    }
  }

  // The end of the list: a spinner while the next page loads, or a retry row when it failed.
  let footer: ReactElement | null = null;
  if (rows.length > 0 && loadingMore) {
    footer = (
      <View style={{ paddingVertical: screen.messagePadding, alignItems: 'center' }}>
        <ActivityIndicator
          color={colors.primary}
          accessibilityLabel={text.loadingMore}
          accessibilityState={{ busy: true }}
        />
      </View>
    );
  } else if (rows.length > 0 && loadMoreFailed) {
    footer = (
      <View
        style={{
          alignItems: 'center',
          gap: screen.chipsGap,
          paddingVertical: screen.messagePadding,
        }}
      >
        <Text style={[typography.body, { color: colors.error }]}>{text.moreError}</Text>
        <Button variant="primary" size="sm" label={text.retry} onPress={onRetryMore} />
      </View>
    );
  }

  return (
    <FlatList
      {...scrollProps}
      data={rows}
      keyExtractor={(provider) => provider.id}
      renderItem={({ item, index }) => (
        <ProviderRow provider={item} locale={locale} divider={index < rows.length - 1} />
      )}
      ListHeaderComponent={header}
      ListEmptyComponent={empty ?? undefined}
      ListFooterComponent={footer ?? undefined}
      onEndReached={onEndReached}
      onEndReachedThreshold={0.5}
      keyboardShouldPersistTaps="handled"
      // The keyboard never hides the reset button of an empty result: a drag closes it (both platforms)
      // and iOS adds its height to the end of the list.
      keyboardDismissMode="on-drag"
      automaticallyAdjustKeyboardInsets
      contentContainerStyle={{
        paddingTop: insets.top + spacing.xl,
        paddingBottom: clearance,
        // Wider on a tablet: the rows keep a readable width in the middle.
        paddingHorizontal: pagePadding(windowWidth, spacing.page, page.maxContentWidth),
      }}
      style={{ flex: 1, backgroundColor: colors.background }}
    />
  );
}
