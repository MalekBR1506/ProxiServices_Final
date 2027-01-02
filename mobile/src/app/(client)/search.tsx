import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Linking, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useCategories } from '@/components/home/useCategories';
import { CategoryPicker } from '@/components/search/CategoryPicker';
import { FilterBar } from '@/components/search/FilterBar';
import { FiltersSheet } from '@/components/search/FiltersSheet';
import { shouldLoadMorePages } from '@/components/search/map';
import { LocationRow } from '@/components/search/LocationRow';
import { SortRow } from '@/components/search/SortRow';
import { MapResults } from '@/components/search/MapResults';
import { RecentSearches } from '@/components/search/RecentSearches';
import { ResultsList } from '@/components/search/ResultsList';
import { SearchBar } from '@/components/search/SearchBar';
import {
  DEBOUNCE_MS,
  DEFAULT_DISTANCE_KM,
  EMPTY_FILTERS,
  hasActiveFilters,
  isInTunisia,
  needsPosition,
  pointIsOutside,
  type Point,
  type SearchFilters,
} from '@/components/search/filters';
import { searchScreenStrings } from '@/components/search/screen-strings';
import { cleanSearch } from '@/components/search/recent';
import { useDebouncedValue } from '@/components/search/useDebouncedValue';
import { useProviderSearch } from '@/components/search/useProviderSearch';
import { useOpenProvider } from '@/components/search/useOpenProvider';
import { useRecentSearches } from '@/components/search/useRecentSearches';
import { useUserPosition } from '@/components/search/useUserPosition';
import { Button, SegmentedControl } from '@/components/ui';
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
  const insets = useSafeAreaInsets();
  const openProvider = useOpenProvider();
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
  // A short message about the pin: how to put it, or why it was refused (outside Tunisia).
  const [pinNotice, setPinNotice] = useState<string | null>(null);

  const position = useUserPosition();
  const recentSearches = useRecentSearches();
  const categories = useCategories();
  const wantsPosition = needsPosition(filters);
  const result = useProviderSearch({
    filters,
    query: debouncedQuery,
    point: position.point,
    wait: wantsPosition && position.status === 'loading',
  });

  // The map shows every result, so it asks the next pages by itself (the list asks them on scroll).
  const { hasMore, loadingMore, loadMoreFailed, loadMore } = result;
  useEffect(() => {
    if (
      shouldLoadMorePages({
        mapOpen: view === 'map',
        hasMore,
        loadingMore,
        failed: loadMoreFailed,
      })
    ) {
      loadMore();
    }
  }, [view, hasMore, loadingMore, loadMoreFailed, loadMore]);

  // A search is remembered when it is submitted, or once its text has produced results (not at
  // each keystroke: the text is the debounced one).
  const savedQuery = useRef('');
  const hasResults = !result.loading && !result.error && (result.items?.length ?? 0) > 0;
  const { add: rememberSearch } = recentSearches;
  useEffect(() => {
    const search = cleanSearch(debouncedQuery);
    if (!hasResults || search === '' || savedQuery.current === search) return;
    savedQuery.current = search;
    rememberSearch(search);
  }, [debouncedQuery, hasResults, rememberSearch]);

  const submit = () => {
    const search = cleanSearch(query);
    if (search === '') return;
    savedQuery.current = search;
    rememberSearch(search);
  };

  const pickRecent = (search: string) => {
    setQuery(search);
    savedQuery.current = search;
    rememberSearch(search);
  };

  // The position is asked only when a filter needs it, never before.
  const change = (next: SearchFilters) => {
    setFilters(next);
    if (needsPosition(next) && position.status !== 'ready') void position.request();
  };

  // A long press on the map puts the pin of the search there, unless it is outside Tunisia.
  const pickPoint = (point: Point) => {
    if (!isInTunisia(point)) {
      setPinNotice(text.location.outside);
      return;
    }
    setPinNotice(null);
    change({ ...filters, location: { kind: 'pin', point } });
  };

  const pickOnMap = () => {
    setView('map');
    setPinNotice(text.location.pinHint);
  };
  const pin = filters.location?.kind === 'pin' ? filters.location.point : null;

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  const count = result.total;
  const countText = text.count[pluralForm(count, locale)].replace('{n}', String(count));
  const where = result.place ? ` ${text.nearPlace.replace('{area}', result.place.area)}` : '';

  // The phone is abroad: the search answers without its position, and says why.
  const outside = pointIsOutside(filters, position.point);
  const positionMessage = outside
    ? text.location.outside
    : wantsPosition && position.status !== 'ready' && position.status !== 'idle'
      ? text.position[position.status]
      : null;

  const header = (
    <View>
      <SearchBar
        value={query}
        onChangeText={setQuery}
        onBack={goBack}
        onSubmit={submit}
        placeholder={text.placeholder}
        backLabel={text.back}
        clearLabel={text.clearField}
      />
      {query === '' ? (
        <RecentSearches
          items={recentSearches.recent}
          text={text}
          onSelect={pickRecent}
          onClear={recentSearches.clear}
        />
      ) : null}
      <CategoryPicker
        categories={categories.data}
        selected={filters.category}
        locale={locale}
        text={text}
        onChange={(category) => change({ ...filters, category })}
      />
      <LocationRow filters={filters} text={text} onChange={change} onPickOnMap={pickOnMap} />
      <FilterBar
        filters={filters}
        categories={categories.data}
        locale={locale}
        text={text}
        placeName={result.place?.area ?? null}
        onChange={change}
        onOpenSheet={() => setSheetOpen(true)}
      />
      <SortRow filters={filters} text={text} onChange={change} />
      {pinNotice === null ? null : (
        <Text
          accessibilityLiveRegion="polite"
          style={[typography.body, { color: colors.textMuted, marginTop: screen.chipsMarginTop }]}
        >
          {pinNotice}
        </Text>
      )}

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

      {view === 'list' && result.items && !result.error ? (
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
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {view === 'map' ? (
        <MapResults
          header={header}
          items={result.items}
          total={result.total}
          error={result.error}
          loading={result.loading}
          loadingMore={result.loadingMore}
          loadMoreFailed={result.loadMoreFailed}
          locale={locale}
          text={text}
          position={position}
          radiusKm={filters.radiusKm ?? (filters.location ? DEFAULT_DISTANCE_KM : null)}
          pin={pin}
          onPickPoint={pickPoint}
          onRetry={result.refresh}
          onRetryMore={() => result.loadMore(true)}
          onOpenProvider={openProvider}
        />
      ) : (
        <ResultsList
          header={header}
          items={result.items}
          error={result.error}
          loading={result.loading}
          loadingMore={result.loadingMore}
          loadMoreFailed={result.loadMoreFailed}
          locale={locale}
          text={text}
          canReset={hasActiveFilters(filters)}
          onRetry={result.refresh}
          onReset={() => change(EMPTY_FILTERS)}
          onEndReached={() => result.loadMore()}
          onRetryMore={() => result.loadMore(true)}
        />
      )}
      {/* Sand band over the status bar, so the rows never run under the clock. */}
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          top: 0,
          start: 0,
          end: 0,
          height: insets.top,
          backgroundColor: colors.background,
        }}
      />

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
        onPickOnMap={pickOnMap}
      />
    </View>
  );
}
