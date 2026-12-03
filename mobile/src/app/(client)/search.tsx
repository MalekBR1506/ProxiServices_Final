import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Linking, Text, View } from 'react-native';

import { useCategories } from '@/components/home/useCategories';
import { FilterBar } from '@/components/search/FilterBar';
import { FiltersSheet } from '@/components/search/FiltersSheet';
import { MapPlaceholder } from '@/components/search/MapPlaceholder';
import { ResultsList } from '@/components/search/ResultsList';
import { SearchBar } from '@/components/search/SearchBar';
import {
  DEBOUNCE_MS,
  EMPTY_FILTERS,
  hasActiveFilters,
  needsPosition,
  type SearchFilters,
} from '@/components/search/filters';
import { searchScreenStrings } from '@/components/search/screen-strings';
import { useDebouncedValue } from '@/components/search/useDebouncedValue';
import { useProviderSearch } from '@/components/search/useProviderSearch';
import { useUserPosition } from '@/components/search/useUserPosition';
import { Button, SegmentedControl, Screen } from '@/components/ui';
import { getAppLocale, pluralForm } from '@/lib/locale';
import { useTheme } from '@/lib/theme';

type ResultsView = 'list' | 'map';

// Search tab (docs/design/screens/12-search-results.png): the search field, filter chips, a list /
// map toggle and the providers from GET /api/providers. The route param `category` (a trade slug,
// from the Home rail) is the starting category.
export default function SearchScreen() {
  const { colors, typography, search } = useTheme();
  const { screen } = search;
  const router = useRouter();
  const locale = getAppLocale();
  const text = searchScreenStrings[locale];
  const params = useLocalSearchParams<{ category?: string }>();
  const categoryParam = typeof params.category === 'string' ? params.category : null;

  const [filters, setFilters] = useState<SearchFilters>({
    ...EMPTY_FILTERS,
    category: categoryParam,
  });
  // The tab stays mounted: a new `category` param from the Home rail replaces the category.
  const [seenParam, setSeenParam] = useState(categoryParam);
  if (seenParam !== categoryParam) {
    setSeenParam(categoryParam);
    setFilters((current) => ({ ...current, category: categoryParam }));
  }

  const [query, setQuery] = useState('');
  const debouncedQuery = useDebouncedValue(query, DEBOUNCE_MS);
  const [view, setView] = useState<ResultsView>('list');
  const [sheetOpen, setSheetOpen] = useState(false);

  const position = useUserPosition();
  const categories = useCategories();
  const wantsPosition = needsPosition(filters);
  const result = useProviderSearch({
    filters,
    query: debouncedQuery,
    point: position.point,
    wait: wantsPosition && position.status === 'loading',
  });

  // The position is asked only when a filter needs it, never before.
  const change = (next: SearchFilters) => {
    setFilters(next);
    if (needsPosition(next) && position.status !== 'ready') void position.request();
  };

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  const count = result.items?.length ?? 0;
  const countText = text.count[pluralForm(count, locale)].replace('{n}', String(count));
  const where = filters.delegation
    ? ` ${text.inDelegation.replace('{delegation}', filters.delegation)}`
    : '';

  const positionMessage =
    wantsPosition && position.status !== 'ready' && position.status !== 'idle'
      ? text.position[position.status]
      : null;

  return (
    <Screen tabBar>
      <SearchBar
        value={query}
        onChangeText={setQuery}
        onBack={goBack}
        placeholder={text.placeholder}
        backLabel={text.back}
        clearLabel={text.clearField}
      />
      <FilterBar
        filters={filters}
        categories={categories.data}
        locale={locale}
        text={text}
        onChange={change}
        onOpenSheet={() => setSheetOpen(true)}
      />

      {positionMessage === null ? null : (
        <View style={{ marginTop: screen.chipsMarginTop, gap: screen.chipsGap }}>
          <Text
            accessibilityLiveRegion="polite"
            style={[typography.body, { color: colors.textMuted }]}
          >
            {positionMessage}
          </Text>
          {position.status === 'denied' || position.status === 'failed' ? (
            <Button
              variant="primary"
              size="sm"
              label={text.position.allow}
              onPress={() => void position.request()}
            />
          ) : null}
          {position.status === 'blocked' ? (
            <Button
              variant="primary"
              size="sm"
              label={text.position.settings}
              onPress={() => void Linking.openSettings()}
            />
          ) : null}
        </View>
      )}

      <SegmentedControl<ResultsView>
        accessibilityLabel={text.viewLabel}
        value={view}
        onChange={setView}
        options={[
          { value: 'list', label: text.viewList },
          { value: 'map', label: text.viewMap },
        ]}
        style={{ marginTop: screen.toggleMarginTop }}
      />

      {view === 'map' ? (
        <View style={{ marginTop: screen.countMarginTop }}>
          <MapPlaceholder text={text} />
        </View>
      ) : (
        <>
          {result.items && !result.error ? (
            <Text
              accessibilityRole="header"
              style={[
                typography.bodyStrong,
                {
                  fontSize: screen.countFontSize,
                  color: colors.textMuted,
                  marginTop: screen.countMarginTop,
                },
              ]}
            >
              {countText + where}
            </Text>
          ) : null}
          <ResultsList
            items={result.items}
            error={result.error}
            loading={result.loading}
            locale={locale}
            text={text}
            canReset={hasActiveFilters(filters)}
            onRetry={result.refresh}
            onReset={() => change(EMPTY_FILTERS)}
          />
        </>
      )}

      <FiltersSheet
        visible={sheetOpen}
        filters={filters}
        categories={categories.data}
        locale={locale}
        text={text}
        onApply={(next) => {
          change(next);
          setSheetOpen(false);
        }}
        onClose={() => setSheetOpen(false)}
      />
    </Screen>
  );
}
