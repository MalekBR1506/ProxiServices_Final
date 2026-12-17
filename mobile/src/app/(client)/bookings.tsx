import { useState } from 'react';
import { ActivityIndicator, FlatList, Text, View } from 'react-native';

import { BookingRow } from '@/components/bookings/BookingRow';
import { useBookings } from '@/components/bookings/useBookings';
import { useTabBarClearance } from '@/components/navigation/FloatingTabBar';
import { EmptyState, ErrorState, LoadingState, Screen, SegmentedControl } from '@/components/ui';
import {
  BOOKING_TABS,
  BOOKINGS_FILTER_LABEL,
  BOOKINGS_LOADING_LABEL,
  filterBookings,
  TAB_EMPTY,
  type BookingTab,
} from '@/lib/bookings';
import { useTheme } from '@/lib/theme';

// "Réservations" tab of a client (docs/design/screens/13-bookings.png): the bookings of the client
// (GET /api/bookings), the latest visit first, with a filter: À venir, Terminées, Annulées.
export default function BookingsScreen() {
  const { colors, typography, spacing } = useTheme();
  const clearance = useTabBarClearance();
  const bookings = useBookings();
  const [tab, setTab] = useState<BookingTab>('upcoming');

  const rows = bookings.status === 'ready' ? filterBookings(bookings.items, tab) : [];

  const header = (
    <View style={{ gap: spacing.lg, paddingBottom: spacing.lg }}>
      <Text accessibilityRole="header" style={[typography.title, { color: colors.text }]}>
        Réservations
      </Text>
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
    empty = (
      <EmptyState icon="calendar" title={TAB_EMPTY[tab].title} message={TAB_EMPTY[tab].text} />
    );
  }

  const footer = (
    <View style={{ gap: spacing.md, paddingTop: spacing.sm }}>
      {bookings.failed === 'more' ? (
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
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => <BookingRow booking={item} />}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        ListFooterComponent={footer}
        contentContainerStyle={{ paddingBottom: clearance }}
      />
    </Screen>
  );
}
