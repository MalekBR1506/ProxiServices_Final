import Feather from '@expo/vector-icons/Feather';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { Button, Card, Select, TextField, useToast } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import {
  MESSAGE_MAX,
  reportBody,
  REASONS,
  sendErrorMessage,
  validateReport,
  type ReportDraftErrors,
  type ReportReason,
} from '@/lib/reports';
import { useTheme } from '@/lib/theme';

// The form "Signaler un problème" of a client for one of their bookings (POST /api/reports): a reason,
// a few words (text only, no photo), then a confirmation. The same rules as the server are checked
// first (lib/reports.ts), and the problems the server finds are shown under the fields.
export function ReportForm({
  bookingId,
  onDone,
}: Readonly<{ bookingId: string; onDone: () => void }>) {
  const { colors, typography, spacing } = useTheme();
  const toast = useToast();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [message, setMessage] = useState('');
  const [errors, setErrors] = useState<ReportDraftErrors>({});
  const [failure, setFailure] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  const submit = async () => {
    const found = validateReport({ reason, message });
    setErrors(found);
    setFailure('');
    if (found.reason || found.message || reason === null) return;

    setSending(true);
    try {
      await api.post('/api/reports', reportBody(bookingId, { reason, message }));
      setSent(true);
      toast.show('Signalement envoyé', 'success');
    } catch (error) {
      const code = error instanceof ApiError ? error.code : 'UNKNOWN';
      // A field the server refuses is shown under it; anything else above the button.
      const fields = error instanceof ApiError ? error.fields : undefined;
      if (code === 'VALIDATION_ERROR' && fields) {
        setErrors({
          reason: fields.reason ? 'Choisissez un motif.' : undefined,
          message: fields.message ? validateReport({ reason, message }).message : undefined,
        });
      }
      setFailure(sendErrorMessage(code));
    } finally {
      setSending(false);
    }
  };

  if (sent) {
    return (
      <Card>
        <View style={{ alignItems: 'center', gap: spacing.md }}>
          <Feather name="check-circle" size={32} color={colors.primary} />
          <Text
            accessibilityRole="header"
            style={[typography.heading, { color: colors.text, textAlign: 'center' }]}
          >
            Merci, votre signalement est envoyé
          </Text>
          <Text style={[typography.body, { color: colors.textMuted, textAlign: 'center' }]}>
            Un administrateur va l&apos;examiner. Vous serez contacté si besoin.
          </Text>
          <Button label="Retour" variant="primary" onPress={onDone} />
        </View>
      </Card>
    );
  }

  return (
    <View style={{ gap: spacing.lg }}>
      <Select
        label="Motif"
        placeholder="Choisir un motif"
        options={REASONS}
        value={reason}
        onValueChange={(value) => {
          setReason(value);
          setErrors((previous) => ({ ...previous, reason: undefined }));
        }}
        error={errors.reason}
        disabled={sending}
        testID="report-reason"
      />
      <View style={{ gap: spacing.xs }}>
        <TextField
          label="Décrivez le problème"
          placeholder="Que s'est-il passé ?"
          value={message}
          onChangeText={(value) => {
            setMessage(value);
            setErrors((previous) => ({ ...previous, message: undefined }));
          }}
          error={errors.message}
          editable={!sending}
          multiline
          maxLength={MESSAGE_MAX}
          testID="report-message"
        />
        <Text
          style={[typography.small, { color: colors.textMuted, textAlign: 'right' }]}
          accessibilityLabel={`${message.length} caractères sur ${MESSAGE_MAX}`}
        >
          {message.length} / {MESSAGE_MAX}
        </Text>
      </View>
      {failure ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Feather name="alert-circle" size={20} color={colors.error} />
          <Text
            accessibilityRole="alert"
            style={[typography.small, { color: colors.error, flex: 1 }]}
          >
            {failure}
          </Text>
        </View>
      ) : null}
      <Button
        label="Envoyer le signalement"
        variant="primary"
        loading={sending}
        disabled={sending}
        onPress={() => void submit()}
        testID="report-submit"
      />
    </View>
  );
}
