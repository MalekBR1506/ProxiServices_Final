import { FlatList, Text, View } from 'react-native';

import { BookingRow } from '@/components/bookings/BookingRow';
import { useBookings } from '@/components/bookings/useBookings';
import { useTabBarClearance } from '@/components/navigation/FloatingTabBar';
import { Button, EmptyState, ErrorState, LoadingState, Screen } from '@/components/ui';
import {
  BOOKINGS_EMPTY_TEXT,
  BOOKINGS_EMPTY_TITLE,
  BOOKINGS_LOADING_LABEL,
  BOOKINGS_MORE_LABEL,
  hasMoreBookings,
} from '@/lib/bookings';
import { useTheme } from '@/lib/theme';

// "Réservations" tab of a client (docs/design/screens/13-bookings.png): the bookings of the client
// (GET /api/bookings), the latest visit first.
export default function BookingsScreen() {
  const { colors, typography, spacing } = useTheme();
  const clearance = useTabBarClearance();
  const bookings = useBookings();

  const header = (
    <View style={{ gap: spacing.xs, paddingBottom: spacing.lg }}>
      <Text accessibilityRole="header" style={[typography.title, { color: colors.text }]}>
        Réservations
      </Text>
    </View>
  );

  let empty;
  if (bookings.status === 'loading') {
    empty = <LoadingState variant="skeleton" rows={4} label={BOOKINGS_LOADING_LABEL} />;
  } else if (bookings.status === 'error') {
    empty = <ErrorState code={bookings.errorCode} onRetry={bookings.retry} />;
  } else {
    empty = (
      <EmptyState icon="calendar" title={BOOKINGS_EMPTY_TITLE} message={BOOKINGS_EMPTY_TEXT} />
    );
  }

  const footer = (
    <View style={{ gap: spacing.md, paddingTop: spacing.sm }}>
      {bookings.failed === 'more' ? (
        <ErrorState compact code={bookings.errorCode} onRetry={bookings.retry} />
      ) : null}
      {bookings.status === 'ready' &&
      bookings.failed === null &&
      hasMoreBookings(bookings.items.length, bookings.total) ? (
        <Button
          label={BOOKINGS_MORE_LABEL}
          variant="secondary"
          loading={bookings.loadingMore}
          onPress={() => void bookings.loadMore()}
        />
      ) : null}
    </View>
  );

  return (
    <Screen scroll={false} tabBar={false} contentStyle={{ flex: 1, paddingBottom: 0 }}>
      <FlatList
        data={bookings.status === 'ready' ? bookings.items : []}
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
