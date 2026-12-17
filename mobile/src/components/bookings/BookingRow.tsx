import { Text, View } from 'react-native';

import { Card } from '@/components/ui';
import {
  bookingSpoken,
  bookingWhen,
  priceRange,
  serviceTitle,
  STATUS_LABELS,
  type ClientBooking,
} from '@/lib/bookings';
import { useTheme } from '@/lib/theme';

// One booking of the client: the provider, the service, when, the price and the status.
// (The coloured status badge, the filter and the actions come in the next steps of I7.)
export function BookingRow({ booking }: Readonly<{ booking: ClientBooking }>) {
  const { colors, typography, spacing } = useTheme();
  const price = priceRange(booking);

  return (
    <Card size="sm" style={{ marginBottom: spacing.md }} testID={`booking-${booking.id}`}>
      {/* One reading for the whole row. */}
      <View accessible accessibilityLabel={bookingSpoken(booking)} style={{ gap: spacing.xs }}>
        <Text style={[typography.bodyStrong, { color: colors.text }]} numberOfLines={2}>
          {booking.provider.name}
        </Text>
        <Text style={[typography.body, { color: colors.text }]} numberOfLines={2}>
          {serviceTitle(booking)}
        </Text>
        <Text style={[typography.small, { color: colors.textMuted }]}>
          {bookingWhen(booking.scheduledAt)}
        </Text>
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: spacing.md,
          }}
        >
          <Text style={[typography.bodyStrong, { color: colors.text }]}>
            {STATUS_LABELS[booking.status]}
          </Text>
          {price ? (
            <Text style={[typography.bodyStrong, { color: colors.accentText }]}>{price}</Text>
          ) : null}
        </View>
      </View>
    </Card>
  );
}
