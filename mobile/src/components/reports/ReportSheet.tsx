import { useState } from 'react';
import { Text, View } from 'react-native';

import { Badge, Button, Sheet, TextField, useToast } from '@/components/ui';
import { ApiError } from '@/lib/api';
import {
  ACTION_LABELS,
  bookingRef,
  changeErrorMessage,
  describeStatus,
  NOTE_MAX,
  nextActions,
  parties,
  reasonLabel,
  type AdminReport,
  type RequestableStatus,
} from '@/lib/reports';
import { useTheme } from '@/lib/theme';

// One olive button for the main action, the others quieter: never terracotta (it is for the one action
// that moves a user forward, not for an admin tool).
const ACTION_VARIANT = { RESOLVED: 'primary', IN_REVIEW: 'secondary', REJECTED: 'ghost' } as const;

type ReportSheetProps = Readonly<{
  // The report that is open, or null when the sheet is closed.
  report: AdminReport | null;
  onClose: () => void;
  // Moves the report to a status, with the optional note. Throws the ApiError when it fails.
  onChange: (id: string, status: RequestableStatus, note: string) => Promise<void>;
}>;

// The report in a bottom sheet: what the client wrote, who reports whom, and the actions an admin can
// take (take it in charge, resolve it, reject it) with an optional note. A closed report is only read.
export function ReportSheet({ report, onClose, onChange }: ReportSheetProps) {
  // The sheet slides out after `report` becomes null: keep the last report to show during the slide.
  const [shown, setShown] = useState<AdminReport | null>(report);
  if (report !== null && report !== shown) setShown(report);

  return (
    <Sheet visible={report !== null} onClose={onClose} title="Signalement" closeLabel="Fermer">
      {shown ? (
        <Body
          // A new report starts with an empty note and no error.
          key={shown.id}
          report={shown}
          onChange={onChange}
          onDone={onClose}
        />
      ) : null}
    </Sheet>
  );
}

function Body({
  report,
  onChange,
  onDone,
}: Readonly<{
  report: AdminReport;
  onChange: ReportSheetProps['onChange'];
  onDone: () => void;
}>) {
  const { colors, typography, spacing } = useTheme();
  const toast = useToast();
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<RequestableStatus | null>(null);
  const [error, setError] = useState('');

  const look = describeStatus(report.status);
  const actions = nextActions(report.status);

  const run = async (status: RequestableStatus) => {
    setBusy(status);
    setError('');
    try {
      await onChange(report.id, status, note);
      toast.show('Signalement mis à jour', 'success');
      onDone();
    } catch (failure) {
      setError(changeErrorMessage(failure instanceof ApiError ? failure.code : 'UNKNOWN'));
    } finally {
      setBusy(null);
    }
  };

  return (
    <View style={{ gap: spacing.lg }}>
      <View style={{ gap: spacing.sm, alignItems: 'flex-start' }}>
        <Badge label={look.label} variant={look.variant} icon={look.icon} />
        <Text accessibilityRole="header" style={[typography.heading, { color: colors.text }]}>
          {reasonLabel(report.reason)}
        </Text>
        <Text style={[typography.small, { color: colors.textMuted }]}>
          {bookingRef(report.booking.id)} · {parties(report)}
        </Text>
      </View>

      <Text style={[typography.body, { color: colors.text }]}>{report.description}</Text>

      {report.adminNote ? (
        <View style={{ gap: spacing.xs }}>
          <Text style={[typography.bodyStrong, { color: colors.text }]}>
            Note de l&apos;administrateur
          </Text>
          <Text style={[typography.body, { color: colors.textMuted }]}>{report.adminNote}</Text>
        </View>
      ) : null}

      {actions.length === 0 ? (
        <Text style={[typography.small, { color: colors.textMuted }]}>
          Ce signalement est clos : il ne peut plus être modifié.
        </Text>
      ) : (
        <View style={{ gap: spacing.md }}>
          <TextField
            label="Note (facultative)"
            value={note}
            onChangeText={setNote}
            maxLength={NOTE_MAX}
            multiline
            editable={busy === null}
            placeholder="Par exemple : remboursé 40 DT"
          />
          {error ? (
            <Text accessibilityRole="alert" style={[typography.small, { color: colors.error }]}>
              {error}
            </Text>
          ) : null}
          {actions.map((status) => (
            <Button
              key={status}
              label={ACTION_LABELS[status]}
              variant={ACTION_VARIANT[status]}
              loading={busy === status}
              disabled={busy !== null}
              onPress={() => void run(status)}
            />
          ))}
        </View>
      )}
    </View>
  );
}
