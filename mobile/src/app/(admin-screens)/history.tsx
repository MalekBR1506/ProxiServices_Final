import Feather from '@expo/vector-icons/Feather';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useState } from 'react';
import { FlatList, I18nManager, Pressable, RefreshControl, Text, View } from 'react-native';

import { AdminLogRow } from '@/components/admin/AdminLogRow';
import { useAdminLog } from '@/components/admin/useAdminLog';
import { Chip, EmptyState, ErrorState, LoadingState, Screen } from '@/components/ui';
import {
  LOG_FILTERS,
  historyErrorMessage,
  type AdminLogItem,
  type LogFilter,
} from '@/lib/admin-log';
import { minTouchTarget, useTheme } from '@/lib/theme';

// "Historique des actions": what the admins did (GET /api/admin/log), newest first. A route of the
// (admin-screens) group: it opens on top of the admin tabs (a stack screen with a back arrow) and only
// an admin can open it (lib/auth-routes.ts).
export default function HistoryScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors, typography, spacing, radius } = useTheme();
  const insets = useSafeAreaInsets();
  const [filter, setFilter] = useState<LogFilter>('all');
  const log = useAdminLog(filter);
  // The reference of the relative dates: one value per render, the same for every row.
  const now = new Date();

  const failedUnderList = log.failed === 'more' || log.failed === 'refresh';

  const header = (
    <View style={{ gap: spacing.lg, paddingHorizontal: spacing.page, paddingBottom: spacing.lg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('buttons.back')}
          hitSlop={spacing.sm}
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/overview'))}
          style={{
            width: minTouchTarget,
            height: minTouchTarget,
            borderRadius: radius.full,
            alignItems: 'center',
            justifyContent: 'center',
            marginStart: -spacing.md,
          }}
        >
          <Feather
            name={I18nManager.isRTL ? 'chevron-right' : 'chevron-left'}
            size={24}
            color={colors.text}
          />
        </Pressable>
        <Text
          accessibilityRole="header"
          numberOfLines={2}
          style={[typography.title, { color: colors.text, flex: 1 }]}
        >
          {t('admin.history.title')}
        </Text>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        {LOG_FILTERS.map((entry) => (
          <Chip
            key={entry.value}
            label={t(entry.labelKey)}
            selected={filter === entry.value}
            onPress={() => setFilter(entry.value)}
          />
        ))}
      </View>
    </View>
  );

  const errorMessage = historyErrorMessage(log.errorCode);

  let empty;
  if (log.status === 'loading') {
    empty = <LoadingState variant="skeleton" rows={5} label={t('admin.history.loading')} />;
  } else if (log.status === 'error') {
    empty = <ErrorState code={log.errorCode} message={errorMessage} onRetry={log.retry} />;
  } else {
    empty = (
      <EmptyState
        icon="clock"
        title={t('admin.history.emptyTitle')}
        message={t('admin.history.emptyText')}
      />
    );
  }

  // A next page or a refresh that failed: the rows stay, with a small retry under them.
  const footer = failedUnderList ? (
    <ErrorState compact code={log.errorCode} message={errorMessage} onRetry={log.retry} />
  ) : log.loadingMore ? (
    <LoadingState label={t('admin.history.loadingMore')} style={{ paddingTop: spacing.md }} />
  ) : null;

  const renderItem = ({ item }: { item: AdminLogItem }) => <AdminLogRow item={item} now={now} />;

  return (
    <Screen scroll={false} padded={false} contentStyle={{ flex: 1, paddingBottom: 0 }}>
      {header}
      <FlatList
        data={log.status === 'ready' ? log.items : []}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        ListEmptyComponent={empty}
        ListFooterComponent={footer ?? undefined}
        onEndReached={() => void log.loadMore()}
        onEndReachedThreshold={0.4}
        refreshControl={
          <RefreshControl
            refreshing={log.refreshing}
            onRefresh={log.refresh}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
        contentContainerStyle={{
          paddingHorizontal: spacing.page,
          paddingBottom: insets.bottom + spacing.xl,
          gap: spacing.md,
        }}
      />
    </Screen>
  );
}
