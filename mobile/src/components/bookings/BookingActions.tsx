import { useState } from 'react';
import { Alert, Text, View } from 'react-native';

import { Button } from '@/components/ui';
import {
  ACCEPT_LABEL,
  acceptAccessibilityLabel,
  canStartJob,
  DECLINE_ALERT_TITLE,
  DECLINE_KEEP_LABEL,
  DECLINE_LABEL,
  declineAccessibilityLabel,
  declineAlertMessage,
  JOB_ALERT_TITLES,
  JOB_KEEP_LABEL,
  JOB_LABELS,
  jobAccessibilityLabel,
  jobAlertMessage,
  nextAction,
  START_TOO_EARLY_HINT,
  type JobAction,
  type ProviderBooking,
  type RequestAnswer,
} from '@/lib/provider-bookings';
import { useTheme } from '@/lib/theme';

// The buttons that move a booking on, for a provider: Accepter and Refuser on a new request, Démarrer or
// Terminer on a job. A decline, a start and a complete ask for a confirmation first. The same buttons
// are on the card of the list and on the detail screen.
export function BookingActions({
  booking,
  onAnswer,
  onAdvance,
}: Readonly<{
  booking: ProviderBooking;
  onAnswer: (booking: ProviderBooking, answer: RequestAnswer) => Promise<void>;
  onAdvance: (booking: ProviderBooking, action: JobAction) => Promise<void>;
}>) {
  const { colors, typography, spacing } = useTheme();
  // The answer that is being sent: both buttons wait until the server has answered.
  const [sending, setSending] = useState<RequestAnswer | null>(null);
  const [advancing, setAdvancing] = useState(false);
  const action = nextAction(booking.status);
  const tooEarly = action === 'IN_PROGRESS' && !canStartJob(booking);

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

  if (booking.status === 'PENDING') {
    return (
      <View style={{ flexDirection: 'row', gap: spacing.md, marginTop: spacing.md }}>
        <View style={{ flex: 1 }}>
          <Button
            label={DECLINE_LABEL}
            testID="decline-booking"
            variant="secondary"
            arrow={false}
            accessibilityLabel={declineAccessibilityLabel(booking)}
            loading={sending === 'DECLINED'}
            disabled={sending !== null}
            onPress={confirmDecline}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Button
            label={ACCEPT_LABEL}
            testID="accept-booking"
            variant="primary"
            accessibilityLabel={acceptAccessibilityLabel(booking)}
            loading={sending === 'ACCEPTED'}
            disabled={sending !== null}
            onPress={() => answer('ACCEPTED')}
          />
        </View>
      </View>
    );
  }

  if (action) {
    return (
      <View style={{ marginTop: spacing.md, gap: spacing.sm }}>
        <Button
          label={JOB_LABELS[action]}
          testID="job-action"
          variant="primary"
          accessibilityLabel={jobAccessibilityLabel(booking, action)}
          loading={advancing}
          disabled={advancing || tooEarly}
          onPress={() => confirmAdvance(action)}
        />
        {tooEarly ? (
          <Text style={[typography.small, { color: colors.textMuted }]}>
            {START_TOO_EARLY_HINT}
          </Text>
        ) : null}
      </View>
    );
  }

  return null;
}
