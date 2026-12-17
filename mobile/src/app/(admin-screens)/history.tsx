import Feather from '@expo/vector-icons/Feather';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  I18nManager,
  Pressable,
  RefreshControl,
  Text,
  View,
} from 'react-native';

import { AdminLogRow } from '@/components/admin/AdminLogRow';
import { useAdminLog } from '@/components/admin/useAdminLog';
import { Button, Card, Chip, Screen } from '@/components/ui';
import { LOG_FILTERS, loadErrorMessage, type AdminLogItem, type LogFilter } from '@/lib/admin-log';
import { minTouchTarget, useTheme } from '@/lib/theme';

// "Historique des actions": what the admins did (GET /api/admin/log), newest first. A route of the
// (admin-screens) group: it opens on top of the admin tabs (a stack screen with a back arrow) and only
// an admin can open it (lib/auth-routes.ts).
export default function HistoryScreen() {
  const router = useRouter();
  const { t } = useTranslation();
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

  let empty;
  if (log.status === 'loading') {
    empty = <Skeleton />;
  } else if (log.status === 'error') {
    empty = (
      <Card>
        <View style={{ alignItems: 'center', gap: spacing.md }}>
          <Feather name="alert-circle" size={28} color={colors.error} />
          <Text
            style={[typography.body, { color: colors.error, textAlign: 'center' }]}
            accessibilityRole="alert"
          >
            {loadErrorMessage(log.errorCode)}
          </Text>
          <Button label={t('buttons.retry')} variant="primary" size="sm" onPress={log.retry} />
        </View>
      </Card>
    );
  } else {
    empty = (
      <Card>
        <View style={{ alignItems: 'center', gap: spacing.sm }}>
          <Feather name="clock" size={28} color={colors.textMuted} />
          <Text
            accessibilityRole="header"
            style={[typography.heading, { color: colors.text, textAlign: 'center' }]}
          >
            {t('admin.history.emptyTitle')}
          </Text>
          <Text style={[typography.body, { color: colors.textMuted, textAlign: 'center' }]}>
            {t('admin.history.emptyText')}
          </Text>
        </View>
      </Card>
    );
  }

  const footer = failedUnderList ? (
    <View style={{ alignItems: 'center', gap: spacing.sm, paddingTop: spacing.md }}>
      <Text style={[typography.small, { color: colors.error }]} accessibilityRole="alert">
        {loadErrorMessage(log.errorCode)}
      </Text>
      <Button label={t('buttons.retry')} variant="primary" size="sm" onPress={log.retry} />
    </View>
  ) : log.loadingMore ? (
    <View style={{ paddingTop: spacing.md }} accessibilityLabel={t('admin.history.loadingMore')}>
      <ActivityIndicator color={colors.primary} />
    </View>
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

// Placeholder rows with the layout of the real ones, while the first page loads.
function Skeleton() {
  const { t } = useTranslation();
  const { colors, spacing, radius } = useTheme();
  const block = { backgroundColor: colors.surfaceAlt, borderRadius: radius.thumbnail } as const;

  return (
    <View
      accessibilityLabel={t('admin.history.loading')}
      accessibilityState={{ busy: true }}
      style={{ gap: spacing.md }}
    >
      {[0, 1, 2, 3, 4].map((index) => (
        <Card key={index} size="sm">
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
            <View style={[block, { width: spacing.xxxl, height: spacing.xxxl }]} />
            <View style={{ flex: 1, gap: spacing.sm }}>
              <View style={[block, { width: '60%', height: spacing.lg }]} />
              <View style={[block, { width: '30%', height: spacing.lg }]} />
              <View style={[block, { width: '45%', height: spacing.md }]} />
            </View>
          </View>
        </Card>
      ))}
    </View>
  );
}
