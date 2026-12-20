import { useCallback, useState } from 'react';
import { useRouter } from 'expo-router';
import { ActivityIndicator, FlatList, RefreshControl, Text, View } from 'react-native';

import { MessagesButton } from '@/components/chat/MessagesButton';
import { useTabBarClearance } from '@/components/navigation/FloatingTabBar';
import { Button, EmptyState, ErrorState, LoadingState, Screen, useToast } from '@/components/ui';
import { notificationHref, type AppNotification } from '@/lib/notifications';
import { useTheme } from '@/lib/theme';

import { NotificationRow } from './NotificationRow';
import { useNotifications } from './useNotifications';

const MARK_FAILED = 'Impossible de marquer la notification comme lue. Réessayez.';
const MARK_ALL_FAILED = 'Impossible de tout marquer comme lu. Réessayez.';

// The notifications tab of the client and of the provider (GET /api/notifications). Unread ones are in
// bold; a tap marks the notification as read (the tab badge goes down at once) and, for a new message,
// opens the chat (lib/notifications.ts, notificationHref).
export function NotificationsScreen() {
  const router = useRouter();
  const toast = useToast();
  const { colors, typography, spacing } = useTheme();
  const clearance = useTabBarClearance();
  const list = useNotifications();
  // The reference of the relative dates: refreshed when the list changes.
  const [now, setNow] = useState(() => new Date());

  const { markRead, markAllRead, refresh } = list;
  const onMarkAll = useCallback(async () => {
    if (!(await markAllRead())) toast.show(MARK_ALL_FAILED, 'error');
  }, [markAllRead, toast]);
  const onPressItem = useCallback(
    async (item: AppNotification) => {
      const href = notificationHref(item);
      const ok = await markRead(item.id);
      if (!ok) toast.show(MARK_FAILED, 'error');
      else if (href) router.push(href);
    },
    [markRead, router, toast],
  );
  const onRefresh = useCallback(() => {
    setNow(new Date());
    refresh();
  }, [refresh]);

  const failedUnderList = list.failed === 'more' || list.failed === 'refresh';

  const header = (
    <View style={{ paddingHorizontal: spacing.page, paddingBottom: spacing.lg, gap: spacing.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <Text
          accessibilityRole="header"
          style={[typography.title, { color: colors.text, flex: 1 }]}
        >
          Notifications
        </Text>
        <MessagesButton />
      </View>
      {list.status === 'ready' && list.unreadCount > 0 ? (
        <Button
          label="Tout marquer comme lu"
          variant="secondary"
          size="sm"
          disabled={list.markingAll}
          onPress={() => void onMarkAll()}
        />
      ) : null}
    </View>
  );

  let empty;
  if (list.status === 'loading') {
    empty = <LoadingState variant="skeleton" rows={4} label="Chargement des notifications" />;
  } else if (list.status === 'error') {
    empty = <ErrorState code={list.errorCode} onRetry={list.retry} />;
  } else {
    empty = (
      <EmptyState
        icon="bell"
        title="Aucune notification"
        message="Les nouvelles de vos réservations apparaîtront ici."
      />
    );
  }

  const footer = failedUnderList ? (
    <ErrorState compact code={list.errorCode} onRetry={list.retry} />
  ) : list.loadingMore ? (
    <View style={{ paddingTop: spacing.md }} accessibilityLabel="Chargement de la suite">
      <ActivityIndicator color={colors.primary} />
    </View>
  ) : null;

  return (
    <Screen scroll={false} padded={false} contentStyle={{ flex: 1, paddingBottom: 0 }}>
      <FlatList
        data={list.status === 'ready' ? list.items : []}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <NotificationRow item={item} now={now} onPress={() => void onPressItem(item)} />
        )}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        ListFooterComponent={footer ?? undefined}
        onEndReached={() => void list.loadMore()}
        onEndReachedThreshold={0.4}
        refreshControl={
          <RefreshControl
            refreshing={list.refreshing}
            onRefresh={onRefresh}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
        contentContainerStyle={{
          paddingHorizontal: spacing.page,
          paddingBottom: clearance,
          gap: spacing.md,
        }}
      />
    </Screen>
  );
}
