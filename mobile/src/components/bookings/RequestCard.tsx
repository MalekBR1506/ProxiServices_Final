import { StyleSheet, Text, View } from 'react-native';

import { Avatar, Badge, Card } from '@/components/ui';
import {
  bookingWhen,
  priceRange,
  serviceTitle,
  STATUS_BADGES,
  STATUS_LABELS,
} from '@/lib/bookings';
import {
  clientShortName,
  FIELD_PRICE,
  FIELD_WHEN,
  FIELD_WHERE,
  requestSpoken,
  REQUESTS_NEW_BADGE,
  type ProviderBooking,
} from '@/lib/provider-bookings';
import { useTheme } from '@/lib/theme';

// One request or job of the provider (docs/design/screens/15-provider-requests.png): the client, the
// service, a badge ("Nouveau" for a request, the status for a job), and when, the price and where.
// (The buttons that answer a request or move a job on come in the next steps of I8.)
export function RequestCard({ booking }: Readonly<{ booking: ProviderBooking }>) {
  const { colors, typography, spacing } = useTheme();
  const price = priceRange(booking);
  const isRequest = booking.status === 'PENDING';
  const name = clientShortName(booking.client.name);

  const field = (label: string, value: string, wide = false) => (
    <View style={{ gap: spacing.xs, flexBasis: wide ? '100%' : '45%', flexGrow: 1 }}>
      <Text style={[typography.small, { color: colors.textMuted }]}>{label}</Text>
      <Text style={[typography.bodyStrong, { color: colors.text }]}>{value}</Text>
    </View>
  );

  return (
    <Card size="sm" style={{ marginBottom: spacing.md }} testID={`request-${booking.id}`}>
      {/* One reading for the whole card; the buttons of the next steps are separate stops. */}
      <View accessible accessibilityLabel={requestSpoken(booking)} style={{ gap: spacing.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <Avatar name={booking.client.name} size="md" />
          <View style={{ flex: 1, gap: spacing.xs }}>
            <Text style={[typography.heading, { color: colors.text }]} numberOfLines={1}>
              {name}
            </Text>
            <Text style={[typography.body, { color: colors.textMuted }]} numberOfLines={2}>
              {serviceTitle(booking)}
            </Text>
          </View>
          {isRequest ? (
            <Badge label={REQUESTS_NEW_BADGE} variant="trade" />
          ) : (
            <Badge
              label={STATUS_LABELS[booking.status]}
              variant={STATUS_BADGES[booking.status].variant}
              icon={STATUS_BADGES[booking.status].icon}
            />
          )}
        </View>
        <View
          style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.line }}
          importantForAccessibility="no"
        />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }}>
          {field(FIELD_WHEN, bookingWhen(booking.scheduledAt))}
          {price ? field(FIELD_PRICE, price) : null}
          {field(FIELD_WHERE, booking.address, true)}
        </View>
      </View>
    </Card>
  );
}
