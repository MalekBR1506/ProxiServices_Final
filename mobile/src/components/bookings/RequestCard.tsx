import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { BookingActions } from '@/components/bookings/BookingActions';
import { MessageButton } from '@/components/chat/MessageButton';
import { ReportButton } from '@/components/reports/ReportButton';
import { Avatar, Badge, Card } from '@/components/ui';
import {
  bookingWhenText,
  priceRange,
  serviceTitle,
  STATUS_BADGES,
  STATUS_LABELS,
} from '@/lib/bookings';
import { bookingDetailHref, detailAccessibilityLabel } from '@/lib/booking-detail';
import { canOpenChat } from '@/lib/chat';
import {
  clientShortName,
  FIELD_PRICE,
  FIELD_WHEN,
  FIELD_WHERE,
  requestSpoken,
  REQUESTS_NEW_BADGE,
  type JobAction,
  urgentTexts,
  type ProviderBooking,
  type AnswerResult,
  type RequestAnswer,
} from '@/lib/provider-bookings';
import { canReport } from '@/lib/reports';
import { useTheme } from '@/lib/theme';

// One request or job of the provider (docs/design/screens/15-provider-requests.png): the client, the
// service, a badge ("Nouveau" for a request, the status for a job), and when, the price and where.
// Tapping the top of the card opens the detail of the booking; the buttons under it (BookingActions)
// answer a request or move a job on.
export function RequestCard({
  booking,
  onAnswer,
  onAdvance,
  reported = false,
}: Readonly<{
  booking: ProviderBooking;
  onAnswer: (
    booking: ProviderBooking,
    answer: RequestAnswer,
    arrivalAt?: string,
  ) => Promise<AnswerResult>;
  onAdvance: (booking: ProviderBooking, action: JobAction) => Promise<void>;
  reported?: boolean;
}>) {
  // Renders again when the language changes (the texts of lib/provider-bookings.ts are live).
  useTranslation();
  const { colors, typography, spacing } = useTheme();
  const router = useRouter();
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
      {/* One reading for the whole top of the card, and one tap to open the detail; the buttons below
          are separate stops. */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${requestSpoken(booking)}. ${detailAccessibilityLabel(booking)}`}
        onPress={() => router.push(bookingDetailHref(booking.id))}
        style={{ gap: spacing.md }}
      >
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
          {isRequest && booking.urgent ? (
            <Badge label={urgentTexts.badge} variant="critical" icon="alert-triangle" />
          ) : isRequest ? (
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
          {field(FIELD_WHEN, bookingWhenText(booking))}
          {price ? field(FIELD_PRICE, price) : null}
          {field(FIELD_WHERE, booking.address, true)}
        </View>
      </Pressable>
      <BookingActions booking={booking} onAnswer={onAnswer} onAdvance={onAdvance} />
      {canOpenChat(booking) ? (
        <MessageButton
          bookingId={booking.id}
          name={booking.client.name}
          style={{ marginTop: spacing.md }}
        />
      ) : null}
      {canReport(booking) ? (
        <ReportButton
          open={reported}
          bookingId={booking.id}
          name={booking.client.name}
          style={{ marginTop: spacing.md }}
        />
      ) : null}
    </Card>
  );
}
