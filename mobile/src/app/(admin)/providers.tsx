import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, FlatList, RefreshControl, Text, View } from 'react-native';

import { ListSearch } from '@/components/admin/ListSearch';
import { ProviderAdminRow } from '@/components/admin/ProviderAdminRow';
import { useAdminProviders } from '@/components/admin/useAdminProviders';
import { useTabBarClearance } from '@/components/navigation/FloatingTabBar';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  Screen,
  SegmentedControl,
  useToast,
} from '@/components/ui';
import { ApiError } from '@/lib/api';
import {
  actionKey,
  changeErrorKey,
  PROVIDER_FILTERS,
  reloadAfterError,
  type AdminProvider,
  type ProviderAction,
  type ProviderStatus,
} from '@/lib/admin-providers';
import { ALL, filterProviders, isFiltering, tradeOptions } from '@/lib/admin-search';
import { pickParam } from '@/lib/admin-stats';
import { currentLanguage } from '@/lib/format';
import { useTheme } from '@/lib/theme';

// Artisans tab of an admin: the providers of one status (GET /api/admin/providers), chosen with the
// segmented control, newest account first. Approve and suspend ask for a confirmation, then call
// PATCH /api/admin/providers/{id}; the row leaves the list at once when its status changes. A search
// field (name, e-mail, phone, delegation, trade) and a trade filter narrow the list; while they are on,
// every page of the status is loaded, so no provider is missed.
export default function ProvidersScreen() {
  const { t } = useTranslation();
  const { colors, typography, spacing } = useTheme();
  const clearance = useTabBarClearance();
  const toast = useToast();
  // A tile of the Résumé tab opens this tab with ?status=PENDING: the status of the param is chosen,
  // when the tab opens and each time the param changes.
  const params = useLocalSearchParams<{ status?: string }>();
  const [filter, setFilter] = useState<ProviderStatus>(
    pickParam(params.status, PROVIDER_FILTERS) ?? 'PENDING',
  );
  const [seenStatus, setSeenStatus] = useState(params.status);
  if (params.status !== seenStatus) {
    setSeenStatus(params.status);
    const wanted = pickParam(params.status, PROVIDER_FILTERS);
    if (wanted) setFilter(wanted);
  }
  const [busyId, setBusyId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [trade, setTrade] = useState<string>(ALL);
  const providers = useAdminProviders(filter);
  const filtering = isFiltering(query, trade);
  const rows = filterProviders(providers.items, query, trade);

  // A search or a filter looks at every provider of the status: the pages that are left are loaded, one
  // after the other (loadMore does nothing while a page is on its way or after a failure).
  const { status, loadingMore, failed, items, total, loadMore } = providers;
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

  const send = async (provider: AdminProvider, action: ProviderAction) => {
    const key = actionKey(action, provider.status);
    setBusyId(provider.id);
    try {
      await providers.changeStatus(provider.id, action);
      toast.show(t(`admin.providers.done.${key}`, { name: provider.name }), 'success');
    } catch (error) {
      const code = error instanceof ApiError ? error.code : 'UNKNOWN';
      toast.show(t(changeErrorKey(code)), 'error');
      if (reloadAfterError(code)) void providers.refresh();
    } finally {
      setBusyId(null);
    }
  };

  // Every change asks first: it is seen by the provider at once (listed or not, able to log in or not).
  const confirm = (provider: AdminProvider, action: ProviderAction) => {
    const key = actionKey(action, provider.status);
    Alert.alert(
      t(`admin.providers.confirm.${key}.title`),
      t(`admin.providers.confirm.${key}.message`, { name: provider.name }),
      [
        { text: t('buttons.cancel'), style: 'cancel' },
        {
          text: t(`admin.providers.actions.${key}`),
          style: action === 'suspend' ? 'destructive' : 'default',
          onPress: () => void send(provider, action),
        },
      ],
    );
  };

  const options = PROVIDER_FILTERS.map((value) => ({
    value,
    label: t(`admin.providers.filters.${value}`),
  }));

  const header = (
    <View style={{ gap: spacing.lg, paddingBottom: spacing.lg }}>
      <Text accessibilityRole="header" style={[typography.title, { color: colors.text }]}>
        {t('tabs.admin.providers')}
      </Text>
      <SegmentedControl
        options={options}
        value={filter}
        onChange={setFilter}
        accessibilityLabel={t('admin.providers.filterLabel')}
      />
      <ListSearch
        query={query}
        onQueryChange={setQuery}
        placeholder={t('admin.search.providersPlaceholder')}
        filterLabel={t('admin.search.trade')}
        allLabel={t('admin.search.allTrades')}
        options={tradeOptions(providers.items, currentLanguage())}
        value={trade}
        onValueChange={setTrade}
      />
    </View>
  );

  let empty;
  if (providers.status === 'loading') {
    empty = <LoadingState variant="skeleton" rows={4} label={t('admin.providers.loading')} />;
  } else if (providers.status === 'error') {
    empty = <ErrorState code={providers.errorCode} onRetry={providers.retry} />;
  } else if (filtering && providers.items.length > 0) {
    empty = (
      <EmptyState
        icon="search"
        title={t('admin.search.noResult')}
        message={t('admin.search.noResultText')}
        actionLabel={t('admin.search.clear')}
        onAction={() => {
          setQuery('');
          setTrade(ALL);
        }}
      />
    );
  } else {
    empty = (
      <EmptyState
        icon="users"
        title={t(`admin.providers.empty.${filter}`)}
        message={t('admin.providers.emptyText')}
      />
    );
  }

  const footer =
    providers.failed !== null ? (
      <ErrorState compact code={providers.errorCode} onRetry={providers.retry} />
    ) : providers.loadingMore ? (
      <LoadingState label={t('admin.providers.loadingMore')} style={{ paddingTop: spacing.md }} />
    ) : null;

  return (
    <Screen scroll={false} contentStyle={{ flex: 1, paddingBottom: 0 }}>
      <FlatList
        data={providers.status === 'ready' ? rows : []}
        keyboardShouldPersistTaps="handled"
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <ProviderAdminRow provider={item} busy={busyId === item.id} onAction={confirm} />
        )}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        ListFooterComponent={footer ?? undefined}
        onEndReached={() => void providers.loadMore()}
        onEndReachedThreshold={0.4}
        refreshControl={
          <RefreshControl
            refreshing={providers.refreshing}
            onRefresh={() => void providers.refresh()}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
        contentContainerStyle={{ gap: spacing.md, paddingBottom: clearance }}
      />
    </Screen>
  );
}
