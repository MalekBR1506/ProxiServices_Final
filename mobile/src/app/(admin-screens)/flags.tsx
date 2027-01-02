import Feather from '@expo/vector-icons/Feather';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, I18nManager, Pressable, RefreshControl, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FlagRow } from '@/components/admin/FlagRow';
import { useAdminFlags } from '@/components/admin/useAdminFlags';
import { Chip, EmptyState, ErrorState, LoadingState, Screen } from '@/components/ui';
import { FLAG_FILTERS, flagsView, type AdminChatFlag, type FlagFilter } from '@/lib/chat-flags';
import { minTouchTarget, useTheme } from '@/lib/theme';

// "Messages signalés": the answers of the chatbot that users flagged (GET /api/admin/chat-flags), newest
// first, with the filter "À voir" / "Vus" and "Marquer comme vu" on each open flag. A route of the
// (admin-screens) group: a stack screen with a back arrow, only for an admin (lib/auth-routes.ts).
export default function FlagsScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors, typography, spacing, radius } = useTheme();
  const insets = useSafeAreaInsets();
  const [filter, setFilter] = useState<FlagFilter>('open');
  const flags = useAdminFlags(filter);
  const now = new Date();

  const view = flagsView(flags.status, flags.items);
  const failedUnderList = flags.failed === 'more' || flags.failed === 'refresh';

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
          {t('admin.flags.title')}
        </Text>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        {FLAG_FILTERS.map((entry) => (
          <Chip
            key={entry.value}
            label={`${t(entry.labelKey)} (${flags.counts[entry.status]})`}
            selected={filter === entry.value}
            onPress={() => setFilter(entry.value)}
          />
        ))}
      </View>
    </View>
  );

  let empty;
  if (view === 'loading') {
    empty = <LoadingState variant="skeleton" rows={4} label={t('admin.flags.loading')} />;
  } else if (view === 'error') {
    empty = <ErrorState code={flags.errorCode} onRetry={flags.retry} />;
  } else {
    empty = (
      <EmptyState
        icon="flag"
        title={t(
          filter === 'open' ? 'admin.flags.emptyOpenTitle' : 'admin.flags.emptyReviewedTitle',
        )}
        message={t(
          filter === 'open' ? 'admin.flags.emptyOpenText' : 'admin.flags.emptyReviewedText',
        )}
      />
    );
  }

  const footer = failedUnderList ? (
    <ErrorState compact code={flags.errorCode} onRetry={flags.retry} />
  ) : flags.loadingMore ? (
    <LoadingState label={t('admin.flags.loadingMore')} style={{ paddingTop: spacing.md }} />
  ) : null;

  const renderItem = ({ item }: { item: AdminChatFlag }) => (
    <FlagRow
      flag={item}
      now={now}
      busy={flags.reviewing.includes(item.id)}
      errorCode={flags.reviewErrors[item.id]}
      onReview={flags.markReviewed}
    />
  );

  return (
    <Screen scroll={false} padded={false} contentStyle={{ flex: 1, paddingBottom: 0 }}>
      {header}
      <FlatList
        data={view === 'data' ? flags.items : []}
        extraData={`${flags.reviewing.join(',')}|${Object.keys(flags.reviewErrors).join(',')}`}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        ListEmptyComponent={empty}
        ListFooterComponent={footer ?? undefined}
        onEndReached={() => void flags.loadMore()}
        onEndReachedThreshold={0.4}
        refreshControl={
          <RefreshControl
            refreshing={flags.refreshing}
            onRefresh={flags.refresh}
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
