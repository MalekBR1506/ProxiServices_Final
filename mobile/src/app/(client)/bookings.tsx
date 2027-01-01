import { useCallback, useRef, useState } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import { ActivityIndicator, FlatList, RefreshControl, Text, View } from 'react-native';

import { BookingRow } from '@/components/bookings/BookingRow';
import { MessagesButton } from '@/components/chat/MessagesButton';
import { useBookings } from '@/components/bookings/useBookings';
import { useOpenReports } from '@/components/reports/useOpenReports';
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
  BOOKING_TABS,
  CANCEL_SUCCESS,
  cancelErrorMessage,
  emptyContent,
  BOOKINGS_FILTER_LABEL,
  BOOKINGS_LOADING_LABEL,
  filterBookings,
  type BookingTab,
  type ClientBooking,
} from '@/lib/bookings';
import { useTheme } from '@/lib/theme';

// "Réservations" tab of a client (docs/design/screens/13-bookings.png): the bookings of the client
// (GET /api/bookings), the latest visit first, with a filter: À venir, Terminées, Annulées.
export default function BookingsScreen() {
  const { colors, typography, spacing } = useTheme();
  const clearance = useTabBarClearance();
  const bookings = useBookings();
  const reported = useOpenReports();
  const toast = useToast();
  const router = useRouter();
  const [tab, setTab] = useState<BookingTab>('upcoming');

  // Back on this screen (after a review for example): the list is read again. Not the first time,
  // the screen is already loading then.
  const { reload } = bookings;
  const opened = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (opened.current) reload();
      opened.current = true;
    }, [reload]),
  );

  // Cancels a booking and tells the client how it went. A booking that already changed (409) is shown
  // again as the server has it.
  const cancelBooking = async (booking: ClientBooking) => {
    try {
      await bookings.cancel(booking.id);
      toast.show(CANCEL_SUCCESS, 'success');
    } catch (error) {
      const code = error instanceof ApiError ? error.code : 'UNKNOWN';
      toast.show(cancelErrorMessage(code), 'error');
      if (code === 'INVALID_TRANSITION' || code === 'NOT_FOUND') bookings.reload();
    }
  };

  const rows = bookings.status === 'ready' ? filterBookings(bookings.items, tab) : [];

  const header = (
    <View style={{ gap: spacing.lg, paddingBottom: spacing.lg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <Text
          accessibilityRole="header"
          style={[typography.title, { color: colors.text, flex: 1 }]}
        >
          Réservations
        </Text>
        <MessagesButton />
      </View>
      <SegmentedControl
        options={BOOKING_TABS}
        value={tab}
        onChange={setTab}
        accessibilityLabel={BOOKINGS_FILTER_LABEL}
      />
    </View>
  );

  let empty;
  if (bookings.status === 'loading') {
    empty = <LoadingState variant="skeleton" rows={4} label={BOOKINGS_LOADING_LABEL} />;
  } else if (bookings.status === 'error') {
    empty = <ErrorState code={bookings.errorCode} onRetry={bookings.retry} />;
  } else if (bookings.loadingMore) {
    // The other pages are still coming: this tab may get rows, so it is not "empty" yet.
    empty = <LoadingState label={BOOKINGS_LOADING_LABEL} />;
  } else {
    const content = emptyContent(bookings.items.length > 0, tab);
    empty = (
      <EmptyState
        icon="calendar"
        title={content.title}
        message={content.text}
        actionLabel={content.actionLabel}
        onAction={() => router.navigate('/search')}
      />
    );
  }

  const footer = (
    <View style={{ gap: spacing.md, paddingTop: spacing.sm }}>
      {bookings.failed === 'more' || bookings.failed === 'refresh' ? (
        <ErrorState compact code={bookings.errorCode} onRetry={bookings.retry} />
      ) : null}
      {bookings.loadingMore && rows.length > 0 ? (
        <View accessibilityLabel={BOOKINGS_LOADING_LABEL}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : null}
    </View>
  );

  return (
    <Screen scroll={false} tabBar={false} contentStyle={{ flex: 1, paddingBottom: 0 }}>
      <FlatList
        data={rows}
        // The list can be pulled down even when it is short (iPhone).
        alwaysBounceVertical
        showsVerticalScrollIndicator={false}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <BookingRow booking={item} onCancel={cancelBooking} reported={reported.has(item.id)} />
        )}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        ListFooterComponent={footer}
        refreshControl={
          <RefreshControl
            refreshing={bookings.refreshing}
            onRefresh={bookings.refresh}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
        contentContainerStyle={{ paddingBottom: clearance }}
      />
    </Screen>
  );
}
