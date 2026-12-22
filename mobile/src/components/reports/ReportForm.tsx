import Feather from '@expo/vector-icons/Feather';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { Button, Card, Select, TextField, useToast } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import {
  DESCRIPTION_MAX,
  reportBody,
  reasonsFor,
  sendErrorMessage,
  validateReport,
  type ReportDraftErrors,
  type ReportReason,
} from '@/lib/reports';
import { useTheme } from '@/lib/theme';

// The form "Signaler un problème" of a client or a provider for one of their bookings (POST /api/reports): a reason,
// a few words (text only, no photo), then a confirmation. The same rules as the server are checked
// first (lib/reports.ts), and the problems the server finds are shown under the fields.
export function ReportForm({
  bookingId,
  onDone,
}: Readonly<{ bookingId: string; onDone: () => void }>) {
  const { colors, typography, spacing } = useTheme();
  const { t } = useTranslation();
  const toast = useToast();
  const { user } = useAuth();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [description, setDescription] = useState('');
  const [errors, setErrors] = useState<ReportDraftErrors>({});
  const [failure, setFailure] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  const submit = async () => {
    const found = validateReport({ reason, description }, t);
    setErrors(found);
    setFailure('');
    if (found.reason || found.description || reason === null) return;

    setSending(true);
    try {
      await api.post('/api/reports', reportBody(bookingId, { reason, description }));
      setSent(true);
      toast.show(t('reports.form.sent'), 'success');
    } catch (error) {
      const code = error instanceof ApiError ? error.code : 'UNKNOWN';
      // A field the server refuses is shown under it; anything else above the button.
      const fields = error instanceof ApiError ? error.fields : undefined;
      if (code === 'VALIDATION_ERROR' && fields) {
        setErrors({
          reason: fields.reason ? t('reports.validation.reasonRequired') : undefined,
          description: fields.description
            ? validateReport({ reason, description }, t).description
            : undefined,
        });
      }
      setFailure(sendErrorMessage(code, t));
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
            {t('reports.form.thanksTitle')}
          </Text>
          <Text style={[typography.body, { color: colors.textMuted, textAlign: 'center' }]}>
            {t('reports.form.thanksText')}
          </Text>
          <Button label={t('buttons.back')} variant="primary" onPress={onDone} />
        </View>
      </Card>
    );
  }

  return (
    <View style={{ gap: spacing.lg }}>
      <Select
        label={t('reports.form.reason')}
        placeholder={t('reports.form.reasonPlaceholder')}
        options={reasonsFor(user?.role, t)}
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
          label={t('reports.form.description')}
          placeholder={t('reports.form.descriptionPlaceholder')}
          value={description}
          onChangeText={(value) => {
            setDescription(value);
            setErrors((previous) => ({ ...previous, description: undefined }));
          }}
          error={errors.description}
          editable={!sending}
          multiline
          maxLength={DESCRIPTION_MAX}
          testID="report-message"
        />
        <Text
          style={[typography.small, { color: colors.textMuted, textAlign: 'right' }]}
          accessibilityLabel={t('reports.form.counterSpoken', {
            length: description.length,
            max: DESCRIPTION_MAX,
          })}
        >
          {description.length} / {DESCRIPTION_MAX}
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
        label={t('reports.form.submit')}
        variant="primary"
        loading={sending}
        disabled={sending}
        onPress={() => void submit()}
        testID="report-submit"
      />
    </View>
  );
}
