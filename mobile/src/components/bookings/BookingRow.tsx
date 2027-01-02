import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Pressable, Text, View } from 'react-native';

import { MessageButton } from '@/components/chat/MessageButton';
import { ReportButton } from '@/components/reports/ReportButton';
import { Badge, Button, Card } from '@/components/ui';
import {
  BOOK_AGAIN_LABEL,
  bookAgainHref,
  bookingSpoken,
  bookingWhenText,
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
import { bookingDetailHref } from '@/lib/booking-detail';
import { canOpenChat } from '@/lib/chat';
import { useTheme } from '@/lib/theme';

type BookingRowProps = Readonly<{
  booking: ClientBooking;
  // Cancels the booking. It never throws: the screen shows the error.
  onCancel: (booking: ClientBooking) => Promise<void>;
  // The client already has an open report on this booking.
  reported?: boolean;
}>;

// One booking of the client: the provider, the service, when, the price, the status, and the cancel
// button while the booking can still be cancelled, or the review button once the job is done.
export function BookingRow({ booking, onCancel, reported = false }: BookingRowProps) {
  const { t } = useTranslation();
  const { colors, typography, spacing } = useTheme();
  const router = useRouter();
  const price = priceRange(booking);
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
      {/* One reading for the booking itself, and one tap to open its detail; the button below is a
          separate stop. */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${bookingSpoken(booking)}. Voir le détail`}
        onPress={() => router.push(bookingDetailHref(booking.id))}
        style={{ gap: spacing.xs }}
        testID={`open-${booking.id}`}
      >
        <Text style={[typography.bodyStrong, { color: colors.text }]} numberOfLines={2}>
          {booking.provider.name}
        </Text>
        <Text style={[typography.body, { color: colors.text }]} numberOfLines={2}>
          {serviceTitle(booking)}
        </Text>
        <Text style={[typography.small, { color: colors.textMuted }]}>
          {bookingWhenText(booking)}
        </Text>
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: spacing.md,
          }}
        >
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, flexShrink: 1 }}>
            <Badge
              label={STATUS_LABELS[booking.status]}
              variant={STATUS_BADGES[booking.status].variant}
              icon={STATUS_BADGES[booking.status].icon}
            />
            {booking.urgent === true && booking.status === 'PENDING' ? (
              <Badge label={t('urgent.badge')} variant="critical" icon="alert-triangle" />
            ) : null}
          </View>
          {price ? (
            <Text style={[typography.bodyStrong, { color: colors.accentText }]}>{price}</Text>
          ) : null}
        </View>
      </Pressable>
      {canOpenChat(booking) ? (
        <MessageButton
          bookingId={booking.id}
          name={booking.provider.name}
          style={{ marginTop: spacing.md }}
        />
      ) : null}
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
      {booking.status === 'EXPIRED' ? (
        <Text style={[typography.small, { color: colors.textMuted, marginTop: spacing.md }]}>
          {t('bookingNotes.expired')}
        </Text>
      ) : null}
      {booking.status === 'EXPIRED' ? (
        <Button
          label={BOOK_AGAIN_LABEL}
          variant="primary"
          size="sm"
          icon="search"
          onPress={() => router.navigate(bookAgainHref(booking))}
          style={{ marginTop: spacing.md }}
          testID={`book-again-${booking.id}`}
        />
      ) : null}
      {canReview(booking) ? (
        <Button
          label={REVIEW_LABEL}
          accessibilityLabel={reviewAccessibilityLabel(booking)}
          variant="primary"
          size="sm"
          icon="star"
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
