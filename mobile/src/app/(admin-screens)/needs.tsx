import Feather from '@expo/vector-icons/Feather';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FlatList, I18nManager, Pressable, RefreshControl, Text, View } from 'react-native';

import { NeedRow } from '@/components/admin/NeedRow';
import { useAdminNeeds } from '@/components/admin/useAdminNeeds';
import { EmptyState, ErrorState, LoadingState, Screen } from '@/components/ui';
import { needsView, openGroupCount, type NeedGroup } from '@/lib/needs';
import { minTouchTarget, useTheme } from '@/lib/theme';

// "Besoins non couverts": what clients asked for in the chatbot and the app did not cover
// (GET /api/admin/needs), one row per keyword, the pending ones first. A route of the (admin-screens)
// group: a stack screen with a back arrow, only for an admin (lib/auth-routes.ts). There is no "mark as
// covered" button: the server covers a need by itself when an admin accepts a trade request.
export default function NeedsScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors, typography, spacing, radius } = useTheme();
  const insets = useSafeAreaInsets();
  const needs = useAdminNeeds();
  // The reference of the relative dates: one value per render, the same for every row.
  const now = new Date();

  const view = needsView(needs.status, needs.items);
  const failedUnderList = view === 'data' && needs.errorCode !== '';

  const header = (
    <View style={{ gap: spacing.sm, paddingHorizontal: spacing.page, paddingBottom: spacing.lg }}>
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
          {t('admin.needs.title')}
        </Text>
      </View>
      {view === 'data' ? (
        <Text style={[typography.small, { color: colors.textMuted }]}>
          {t('admin.needs.summary', { n: openGroupCount(needs.items) })}
        </Text>
      ) : null}
    </View>
  );

  let empty;
  if (view === 'loading') {
    empty = <LoadingState variant="skeleton" rows={4} label={t('admin.needs.loading')} />;
  } else if (view === 'error') {
    empty = <ErrorState code={needs.errorCode} onRetry={needs.retry} />;
  } else {
    empty = (
      <EmptyState
        icon="search"
        title={t('admin.needs.emptyTitle')}
        message={t('admin.needs.emptyText')}
      />
    );
  }

  const renderItem = ({ item }: { item: NeedGroup }) => <NeedRow group={item} now={now} />;

  return (
    <Screen scroll={false} padded={false} contentStyle={{ flex: 1, paddingBottom: 0 }}>
      {header}
      <FlatList
        data={view === 'data' ? needs.items : []}
        keyExtractor={(item) => item.keyword}
        renderItem={renderItem}
        ListEmptyComponent={empty}
        ListFooterComponent={
          failedUnderList ? (
            <ErrorState compact code={needs.errorCode} onRetry={needs.refresh} />
          ) : undefined
        }
        refreshControl={
          <RefreshControl
            refreshing={needs.refreshing}
            onRefresh={needs.refresh}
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
