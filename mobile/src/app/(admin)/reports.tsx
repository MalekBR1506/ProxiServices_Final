import Feather from '@expo/vector-icons/Feather';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, FlatList, RefreshControl, ScrollView, Text, View } from 'react-native';

import { ListSearch } from '@/components/admin/ListSearch';
import { ReportRow } from '@/components/reports/ReportRow';
import { ReportsSkeleton } from '@/components/reports/ReportsSkeleton';
import { ReportSheet } from '@/components/reports/ReportSheet';
import { useAdminReports } from '@/components/reports/useAdminReports';
import { useResolutionTime } from '@/components/reports/useResolutionTime';
import { useTabBarClearance } from '@/components/navigation/FloatingTabBar';
import { Button, Card, Chip, EmptyState, Screen, StatTile } from '@/components/ui';
import { ALL, filterReports, isFiltering, REPORT_REASONS } from '@/lib/admin-search';
import { pickParam } from '@/lib/admin-stats';
import {
  chipLabel,
  loadErrorMessage,
  REPORT_FILTERS,
  RESOLUTION_GOAL_TEXT,
  resolutionValue,
  type AdminReport,
  type ReportFilter,
} from '@/lib/reports';
import { useTheme } from '@/lib/theme';

// "Signalements" tab of an admin (docs/design/screens/20-admin-reports.png): the problems that clients
// reported about their bookings (GET /api/admin/reports), filter chips with their counts, newest first,
// and the average time to resolve. A tap on a row opens the report in a sheet, where the admin takes it
// in charge, resolves it or rejects it. A search field (names, description, note, end of the booking
// id) and a reason filter narrow the list; while they are on, every page of the status is loaded.
export default function ReportsScreen() {
  const { colors, typography, spacing } = useTheme();
  const clearance = useTabBarClearance();
  // A tile of the Résumé tab opens this tab with ?filter=open (or resolved): that filter is chosen, when
  // the tab opens and each time the param changes.
  const params = useLocalSearchParams<{ filter?: string }>();
  const filterValues = REPORT_FILTERS.map((entry) => entry.value);
  const [filter, setFilter] = useState<ReportFilter>(
    pickParam(params.filter, filterValues) ?? 'all',
  );
  const [seenFilter, setSeenFilter] = useState(params.filter);
  if (params.filter !== seenFilter) {
    setSeenFilter(params.filter);
    const wanted = pickParam(params.filter, filterValues);
    if (wanted) setFilter(wanted);
  }
  const [open, setOpen] = useState<AdminReport | null>(null);
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [reason, setReason] = useState<string>(ALL);
  const reports = useAdminReports(filter);
  const filtering = isFiltering(query, reason);
  const rows = filterReports(reports.items, query, reason);

  // A search or a filter looks at every report of the status: the pages that are left are loaded.
  const { status, loadingMore, failed, items, total, loadMore } = reports;
  useEffect(() => {
    if (
      filtering &&
      status === 'ready' &&
      !loadingMore &&
      failed === null &&
      items.length < total
    ) {
      void loadMore();
    }
  }, [filtering, status, loadingMore, failed, items.length, total, loadMore]);
  const resolution = useResolutionTime(reports.items);
  // The reference of the relative dates: one value per render, the same for every row.
  const now = new Date();

  const failedUnderList = reports.failed === 'more' || reports.failed === 'refresh';

  const header = (
    <View style={{ gap: spacing.lg, paddingBottom: spacing.md }}>
      <View style={{ gap: spacing.xs }}>
        <Text style={[typography.body, { color: colors.textMuted }]}>Administration</Text>
        <Text accessibilityRole="header" style={[typography.title, { color: colors.text }]}>
          Signalements
        </Text>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        accessibilityRole="tablist"
        // The chips go to the edges of the screen, like a rail.
        style={{ marginHorizontal: -spacing.page }}
        contentContainerStyle={{ gap: spacing.sm, paddingHorizontal: spacing.page }}
      >
        {REPORT_FILTERS.map((entry) => (
          <Chip
            key={entry.value}
            label={chipLabel(entry.value, reports.counts)}
            selected={filter === entry.value}
            onPress={() => setFilter(entry.value)}
            testID={`reports-filter-${entry.value}`}
          />
        ))}
      </ScrollView>
      <ListSearch
        query={query}
        onQueryChange={setQuery}
        placeholder={t('admin.search.reportsPlaceholder')}
        filterLabel={t('admin.search.reason')}
        allLabel={t('admin.search.allReasons')}
        options={REPORT_REASONS.map((value) => ({
          value,
          label: t(`admin.search.reasons.${value}`),
        }))}
        value={reason}
        onValueChange={setReason}
      />
    </View>
  );

  let empty;
  if (reports.status === 'loading') {
    empty = <ReportsSkeleton />;
  } else if (reports.status === 'error') {
    empty = (
      <Card>
        <View style={{ alignItems: 'center', gap: spacing.md }}>
          <Feather name="alert-circle" size={28} color={colors.error} />
          <Text
            style={[typography.body, { color: colors.error, textAlign: 'center' }]}
            accessibilityRole="alert"
          >
            {loadErrorMessage(reports.errorCode)}
          </Text>
          <Button label="Réessayer" variant="primary" size="sm" onPress={reports.retry} />
        </View>
      </Card>
    );
  } else if (filtering && reports.items.length > 0) {
    empty = (
      <EmptyState
        icon="search"
        title={t('admin.search.noResult')}
        message={t('admin.search.noResultText')}
        actionLabel={t('admin.search.clear')}
        onAction={() => {
          setQuery('');
          setReason(ALL);
        }}
      />
    );
  } else {
    empty = (
      <Card>
        <View style={{ alignItems: 'center', gap: spacing.sm }}>
          <Feather name="flag" size={28} color={colors.textMuted} />
          <Text
            accessibilityRole="header"
            style={[typography.heading, { color: colors.text, textAlign: 'center' }]}
          >
            Aucun signalement
          </Text>
          <Text style={[typography.body, { color: colors.textMuted, textAlign: 'center' }]}>
            {filter === 'all'
              ? 'Les problèmes signalés par les clients et les artisans apparaîtront ici.'
              : 'Aucun signalement dans cette catégorie.'}
          </Text>
        </View>
      </Card>
    );
  }

  const footer = (
    <View style={{ gap: spacing.lg, paddingTop: spacing.md }}>
      {failedUnderList ? (
        <View style={{ alignItems: 'center', gap: spacing.sm }}>
          <Text style={[typography.small, { color: colors.error }]} accessibilityRole="alert">
            {loadErrorMessage(reports.errorCode)}
          </Text>
          <Button label="Réessayer" variant="primary" size="sm" onPress={reports.retry} />
        </View>
      ) : null}
      {reports.loadingMore ? (
        <View accessibilityLabel="Chargement de la suite">
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : null}
      {resolution.known ? (
        <StatTile
          tone="alert"
          label="Délai moyen de résolution"
          value={resolutionValue(resolution.days)}
          delta={RESOLUTION_GOAL_TEXT}
          deltaIcon="target"
          testID="resolution-card"
        />
      ) : null}
    </View>
  );

  return (
    <Screen scroll={false} tabBar={false} contentStyle={{ flex: 1, paddingBottom: 0 }}>
      <FlatList
        data={reports.status === 'ready' ? rows : []}
        keyboardShouldPersistTaps="handled"
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <ReportRow report={item} now={now} onPress={() => setOpen(item)} />
        )}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        ListFooterComponent={footer}
        onEndReached={() => void reports.loadMore()}
        onEndReachedThreshold={0.4}
        refreshControl={
          <RefreshControl
            refreshing={reports.refreshing}
            onRefresh={reports.refresh}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
        contentContainerStyle={{ paddingBottom: clearance }}
      />
      <ReportSheet report={open} onClose={() => setOpen(null)} onChange={reports.changeStatus} />
    </Screen>
  );
}
