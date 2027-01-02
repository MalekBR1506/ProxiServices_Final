import { useCallback, useRef, useState } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import { ActivityIndicator, FlatList, RefreshControl, Text, View } from 'react-native';

import { BookingRow } from '@/components/bookings/BookingRow';
import { useBookings } from '@/components/bookings/useBookings';
import { useOpenReports } from '@/components/reports/useOpenReports';
import { useTabBarClearance } from '@/components/navigation/FloatingTabBar';
import { ChipTabs, EmptyState, ErrorState, LoadingState, Screen, useToast } from '@/components/ui';
import { ApiError } from '@/lib/api';
import {
  BOOKING_TAB_STRINGS,
  BOOKING_TAB_ROWS,
  CANCEL_SUCCESS,
  cancelErrorMessage,
  emptyContent,
  BOOKINGS_LOADING_LABEL,
  filterBookings,
  firstTab,
  tabSpoken,
  type BookingTab,
  type ClientBooking,
} from '@/lib/bookings';
import { useAppLocale } from '@/lib/locale';
import { useTheme } from '@/lib/theme';

// "Réservations" tab of a client (docs/design/screens/13-bookings.png): the bookings of the client
// (GET /api/bookings), the latest visit first, with one chip per state on two lines (En attente, Acceptées, En cours / Terminées, Annulées, Refusées, Expirées),
// each with its count.
export default function BookingsScreen() {
  const { colors, typography, spacing } = useTheme();
  const clearance = useTabBarClearance();
  const bookings = useBookings();
  const reported = useOpenReports();
  const toast = useToast();
  const router = useRouter();
  const locale = useAppLocale();
  const tabText = BOOKING_TAB_STRINGS[locale];
  // null until the bookings are there: the screen then opens on the first chip that has one.
  const [picked, setPicked] = useState<BookingTab | null>(null);
  if (picked === null && bookings.status === 'ready' && !bookings.loadingMore) {
    if (bookings.items.length > 0) setPicked(firstTab(bookings.items));
  }
  // A chip whose last booking went away (a cancel) is empty and greyed out: the list moves to the first
  // chip that still has one.
  const count = (value: BookingTab) =>
    bookings.status === 'ready' ? filterBookings(bookings.items, value).length : 0;
  let tab = picked ?? (bookings.status === 'ready' ? firstTab(bookings.items) : 'pending');
  if (bookings.status === 'ready' && count(tab) === 0) tab = firstTab(bookings.items);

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
      <Text accessibilityRole="header" style={[typography.title, { color: colors.text }]}>
        Réservations
      </Text>
      <ChipTabs
        rows={BOOKING_TAB_ROWS.map((line) =>
          line.map((value) => ({
            value,
            label: tabText[value].label,
            count: count(value),
            spoken: tabSpoken(tabText[value].label, count(value)),
          })),
        )}
        value={tab}
        onChange={setPicked}
        accessibilityLabel={tabText.filter}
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
    const content = emptyContent(bookings.items.length > 0, tab, locale);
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
