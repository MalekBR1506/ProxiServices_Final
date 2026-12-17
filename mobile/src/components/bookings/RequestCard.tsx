import { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { Avatar, Badge, Button, Card } from '@/components/ui';
import {
  bookingWhen,
  priceRange,
  serviceTitle,
  STATUS_BADGES,
  STATUS_LABELS,
} from '@/lib/bookings';
import {
  ACCEPT_LABEL,
  acceptAccessibilityLabel,
  clientShortName,
  DECLINE_ALERT_TITLE,
  DECLINE_KEEP_LABEL,
  DECLINE_LABEL,
  declineAccessibilityLabel,
  declineAlertMessage,
  FIELD_PRICE,
  FIELD_WHEN,
  FIELD_WHERE,
  JOB_ALERT_TITLES,
  JOB_KEEP_LABEL,
  JOB_LABELS,
  jobAccessibilityLabel,
  jobAlertMessage,
  nextAction,
  requestSpoken,
  REQUESTS_NEW_BADGE,
  type JobAction,
  type ProviderBooking,
  type RequestAnswer,
} from '@/lib/provider-bookings';
import { useTheme } from '@/lib/theme';

// One request or job of the provider (docs/design/screens/15-provider-requests.png): the client, the
// service, a badge ("Nouveau" for a request, the status for a job), and when, the price and where.
// A new request has the buttons Accepter and Refuser; a job has Démarrer or Terminer. A decline, a start
// and a complete ask for a confirmation first.
export function RequestCard({
  booking,
  onAnswer,
  onAdvance,
}: Readonly<{
  booking: ProviderBooking;
  onAnswer: (booking: ProviderBooking, answer: RequestAnswer) => Promise<void>;
  onAdvance: (booking: ProviderBooking, action: JobAction) => Promise<void>;
}>) {
  const { colors, typography, spacing } = useTheme();
  const price = priceRange(booking);
  const isRequest = booking.status === 'PENDING';
  // The answer that is being sent: both buttons wait until the server has answered.
  const [sending, setSending] = useState<RequestAnswer | null>(null);
  const name = clientShortName(booking.client.name);

  const answer = (choice: RequestAnswer) => {
    setSending(choice);
    void onAnswer(booking, choice).finally(() => setSending(null));
  };

  const confirmDecline = () => {
    Alert.alert(DECLINE_ALERT_TITLE, declineAlertMessage(booking), [
      { text: DECLINE_KEEP_LABEL, style: 'cancel' },
      { text: DECLINE_LABEL, style: 'destructive', onPress: () => answer('DECLINED') },
    ]);
  };

  // The job moves on (start, complete) after a confirmation; the button waits for the server.
  const action = nextAction(booking.status);
  const [advancing, setAdvancing] = useState(false);
  const confirmAdvance = (move: JobAction) => {
    Alert.alert(JOB_ALERT_TITLES[move], jobAlertMessage(booking), [
      { text: JOB_KEEP_LABEL, style: 'cancel' },
      {
        text: JOB_LABELS[move],
        onPress: () => {
          setAdvancing(true);
          void onAdvance(booking, move).finally(() => setAdvancing(false));
        },
      },
    ]);
  };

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
      {isRequest ? (
        <View style={{ flexDirection: 'row', gap: spacing.md, marginTop: spacing.md }}>
          <View style={{ flex: 1 }}>
            <Button
              label={DECLINE_LABEL}
              variant="secondary"
              accessibilityLabel={declineAccessibilityLabel(booking)}
              loading={sending === 'DECLINED'}
              disabled={sending !== null}
              onPress={confirmDecline}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Button
              label={ACCEPT_LABEL}
              variant="primary"
              accessibilityLabel={acceptAccessibilityLabel(booking)}
              loading={sending === 'ACCEPTED'}
              disabled={sending !== null}
              onPress={() => answer('ACCEPTED')}
            />
          </View>
        </View>
      ) : null}
      {action ? (
        <View style={{ marginTop: spacing.md }}>
          <Button
            label={JOB_LABELS[action]}
            variant="primary"
            accessibilityLabel={jobAccessibilityLabel(booking, action)}
            loading={advancing}
            disabled={advancing}
            onPress={() => confirmAdvance(action)}
          />
        </View>
      ) : null}
    </Card>
  );
}
