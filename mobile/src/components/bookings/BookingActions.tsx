import { useState } from 'react';
import { Alert, Text, View } from 'react-native';

import { Button } from '@/components/ui';

import { ArrivalSheet } from './ArrivalSheet';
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
  urgentTexts,
  type AnswerResult,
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
  onAnswer: (
    booking: ProviderBooking,
    answer: RequestAnswer,
    arrivalAt?: string,
  ) => Promise<AnswerResult>;
  onAdvance: (booking: ProviderBooking, action: JobAction) => Promise<void>;
}>) {
  const { colors, typography, spacing } = useTheme();
  // The answer that is being sent: both buttons wait until the server has answered.
  const [sending, setSending] = useState<RequestAnswer | null>(null);
  const [advancing, setAdvancing] = useState(false);
  // An urgent request is accepted with an arrival time, chosen in a sheet.
  const [choosing, setChoosing] = useState(false);
  // Set when the chosen arrival time is not free: the sheet stays open and says so.
  const [arrivalError, setArrivalError] = useState<string | null>(null);
  const action = nextAction(booking.status);
  const tooEarly = action === 'IN_PROGRESS' && !canStartJob(booking);

  const answer = (choice: RequestAnswer, arrivalAt?: string) => {
    setSending(choice);
    void onAnswer(booking, choice, arrivalAt).finally(() => setSending(null));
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
            variant="primary"
            accessibilityLabel={acceptAccessibilityLabel(booking)}
            loading={sending === 'ACCEPTED'}
            disabled={sending !== null}
            onPress={() => {
              if (!booking.urgent) {
                answer('ACCEPTED');
                return;
              }
              setArrivalError(null);
              setChoosing(true);
            }}
          />
        </View>
        {booking.urgent ? (
          <ArrivalSheet
            visible={choosing}
            onClose={() => setChoosing(false)}
            error={arrivalError}
            sending={sending === 'ACCEPTED'}
            onConfirm={(at) => {
              setArrivalError(null);
              setSending('ACCEPTED');
              void onAnswer(booking, 'ACCEPTED', at.toISOString())
                .then((result) => {
                  if (result === 'SLOT_TAKEN') setArrivalError(urgentTexts.slotTaken);
                  else setChoosing(false);
                })
                .finally(() => setSending(null));
            }}
          />
        ) : null}
      </View>
    );
  }

  if (action) {
    return (
      <View style={{ marginTop: spacing.md, gap: spacing.sm }}>
        <Button
          label={JOB_LABELS[action]}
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
