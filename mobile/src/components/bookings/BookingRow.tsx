import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Text, View } from 'react-native';

import { ReportButton } from '@/components/reports/ReportButton';
import { Badge, Button, Card } from '@/components/ui';
import {
  bookingSpoken,
  bookingWhen,
  canCancel,
  canReview,
  CANCEL_ALERT_TITLE,
  cancelAlertMessage,
  CANCEL_KEEP_LABEL,
  CANCEL_LABEL,
  priceRange,
  REVIEW_LABEL,
  reviewAccessibilityLabel,
  reviewHref,
  serviceTitle,
  STATUS_BADGES,
  STATUS_LABELS,
  type ClientBooking,
} from '@/lib/bookings';
import { canReport } from '@/lib/reports';
import { useTheme } from '@/lib/theme';

type BookingRowProps = Readonly<{
  booking: ClientBooking;
  // Cancels the booking. It never throws: the screen shows the error.
  onCancel: (booking: ClientBooking) => Promise<void>;
  // The client already has an open report on this booking.
  reported?: boolean;
}>;

// One booking of the client: the provider, the service, when, the price, the status, and the cancel
// button while the booking can still be cancelled, or the review button once it is finished.
export function BookingRow({ booking, onCancel, reported = false }: BookingRowProps) {
  const { colors, typography, spacing } = useTheme();
  const price = priceRange(booking);
  const router = useRouter();
  const [cancelling, setCancelling] = useState(false);

  const confirmCancel = () => {
    Alert.alert(CANCEL_ALERT_TITLE, cancelAlertMessage(booking), [
      { text: CANCEL_KEEP_LABEL, style: 'cancel' },
      {
        text: CANCEL_LABEL,
        style: 'destructive',
        onPress: () => {
          setCancelling(true);
          void onCancel(booking).finally(() => setCancelling(false));
        },
      },
    ]);
  };

  return (
    <Card size="sm" style={{ marginBottom: spacing.md }} testID={`booking-${booking.id}`}>
      {/* One reading for the booking itself; the button below is a separate stop. */}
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
          <Badge
            label={STATUS_LABELS[booking.status]}
            variant={STATUS_BADGES[booking.status].variant}
            icon={STATUS_BADGES[booking.status].icon}
          />
          {price ? (
            <Text style={[typography.bodyStrong, { color: colors.accentText }]}>{price}</Text>
          ) : null}
        </View>
      </View>
      {canCancel(booking.status) ? (
        <Button
          label={CANCEL_LABEL}
          variant="ghost"
          size="sm"
          icon="x"
          loading={cancelling}
          onPress={confirmCancel}
          style={{ marginTop: spacing.md }}
          testID={`cancel-${booking.id}`}
        />
      ) : null}
      {canReview(booking) ? (
        <Button
          label={REVIEW_LABEL}
          variant="secondary"
          size="sm"
          icon="star"
          accessibilityLabel={reviewAccessibilityLabel(booking)}
          onPress={() => router.push(reviewHref(booking.id))}
          style={{ marginTop: spacing.md }}
          testID={`review-${booking.id}`}
        />
      ) : null}
      {canReport(booking) ? (
        <ReportButton
          open={reported}
          bookingId={booking.id}
          name={booking.provider.name}
          style={{ marginTop: spacing.md }}
        />
      ) : null}
    </Card>
  );
}
