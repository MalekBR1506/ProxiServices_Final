import { useState, type ReactNode } from 'react';
import { Text, View } from 'react-native';

import { Button, Card, Chip, SegmentedControl, TextField, useToast } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import {
  canDecide,
  decisionBody,
  DECISION_NOTE_MAX,
  otherSide,
  readEffects,
  userIdOf,
  warningBody,
  warningPath,
  WARNING_REASONS,
  type Decision,
  type Evidence,
  type EvidenceReport,
  type Side,
  type WarningDraft,
  type WarningEffects,
  type WarningSeverity,
} from '@/lib/evidence';
import { isClosed } from '@/lib/reports';
import { useTheme } from '@/lib/theme';

import type { EvidenceTexts } from './evidence-strings';
import { actionError, effectsLines, labelOf, otherSideText } from './evidence-view';

// The decision on a report, under its evidence (task R33): ask the other side for its version (by
// hand: there is no route for it yet), give a warning if needed through Malek's route
// (POST /api/admin/users/{id}/warnings), then close the report with a written decision
// (PATCH /api/admin/reports/{id}). The evidence itself is never changed.

function Group({ title, children }: Readonly<{ title: string; children: ReactNode }>) {
  const { colors, typography, spacing } = useTheme();
  return (
    <View style={{ gap: spacing.sm }}>
      <Text style={[typography.bodyStrong, { color: colors.text }]}>{title}</Text>
      {children}
    </View>
  );
}

function codeOf(error: unknown): string {
  return error instanceof ApiError ? error.code : 'UNKNOWN';
}

export function DecisionPanel({
  evidence,
  report,
  texts,
  onClosed,
}: Readonly<{
  evidence: Evidence;
  report: EvidenceReport;
  texts: EvidenceTexts;
  // Called once the report is closed (the screen goes back to the reports).
  onClosed: () => void;
}>) {
  const { colors, typography, spacing } = useTheme();
  const toast = useToast();
  const { decision } = texts;
  // By default the warning goes to the side the report is about: the one that did not file it.
  const [warning, setWarning] = useState<WarningDraft>({
    who: otherSide(report.filedBy) ?? 'PROVIDER',
    reason: WARNING_REASONS.includes(report.reason as WarningDraft['reason'])
      ? (report.reason as WarningDraft['reason'])
      : 'OTHER',
    severity: 'NORMAL',
    note: '',
  });
  const [warningBusy, setWarningBusy] = useState(false);
  const [warningError, setWarningError] = useState('');
  const [effects, setEffects] = useState<WarningEffects | null>(null);
  const [note, setNote] = useState('');
  const [closing, setClosing] = useState<Decision | null>(null);
  const [closeError, setCloseError] = useState('');

  if (isClosed(report.status)) {
    return (
      <Card>
        <Text style={[typography.body, { color: colors.textMuted }]}>{decision.closed}</Text>
      </Card>
    );
  }

  const warnedUser = userIdOf(evidence, warning.who);

  const giveWarning = async () => {
    if (warnedUser === null) return;
    setWarningBusy(true);
    setWarningError('');
    try {
      const body = await api.post<unknown>(
        warningPath(warnedUser),
        warningBody(report.id, warning),
      );
      setEffects(
        readEffects(body) ?? {
          warningsInLast3Months: null,
          suspendedUntil: null,
          suspendedIndefinitely: false,
          rankingPenaltyUntil: null,
          confirmEachBooking: false,
        },
      );
      toast.show(decision.warningGiven, 'success');
    } catch (error) {
      setWarningError(actionError(codeOf(error), texts));
    } finally {
      setWarningBusy(false);
    }
  };

  const close = async (target: Decision) => {
    if (note.trim() === '') {
      setCloseError(decision.noteRequired);
      return;
    }
    setClosing(target);
    setCloseError('');
    try {
      await api.patch(
        `/api/admin/reports/${encodeURIComponent(report.id)}`,
        decisionBody(target, note),
      );
      toast.show(decision.closedToast, 'success');
      onClosed();
    } catch (error) {
      setCloseError(actionError(codeOf(error), texts));
    } finally {
      setClosing(null);
    }
  };

  const sides: Side[] = ['CLIENT', 'PROVIDER'];

  return (
    <Card>
      <View style={{ gap: spacing.lg }}>
        <Text accessibilityRole="header" style={[typography.heading, { color: colors.text }]}>
          {decision.title}
        </Text>

        <Group title={decision.otherSideTitle}>
          <Text style={[typography.body, { color: colors.text }]}>
            {otherSideText(evidence, report.filedBy, texts)}
          </Text>
        </Group>

        <Group title={decision.warningTitle}>
          {effects === null ? (
            <View style={{ gap: spacing.md }}>
              <Text style={[typography.small, { color: colors.textMuted }]}>
                {decision.warningWho}
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                {sides.map((side) => (
                  <Chip
                    key={side}
                    label={texts.sides[side]}
                    selected={warning.who === side}
                    onPress={() => setWarning({ ...warning, who: side })}
                  />
                ))}
              </View>
              <Text style={[typography.small, { color: colors.textMuted }]}>
                {decision.warningReason}
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                {WARNING_REASONS.map((reason) => (
                  <Chip
                    key={reason}
                    label={labelOf(texts.reasons, reason)}
                    selected={warning.reason === reason}
                    onPress={() => setWarning({ ...warning, reason })}
                  />
                ))}
              </View>
              <SegmentedControl<WarningSeverity>
                accessibilityLabel={decision.severity}
                value={warning.severity}
                onChange={(severity) => setWarning({ ...warning, severity })}
                options={[
                  { value: 'NORMAL', label: decision.severityNormal },
                  { value: 'SERIOUS', label: decision.severitySerious },
                ]}
              />
              <TextField
                label={decision.warningNote}
                value={warning.note}
                onChangeText={(value) => setWarning({ ...warning, note: value })}
                maxLength={DECISION_NOTE_MAX}
                multiline
                editable={!warningBusy}
              />
              {warnedUser === null ? (
                <Text style={[typography.small, { color: colors.textMuted }]}>
                  {decision.noUser}
                </Text>
              ) : null}
              {warningError ? (
                <Text accessibilityRole="alert" style={[typography.small, { color: colors.error }]}>
                  {warningError}
                </Text>
              ) : null}
              <Button
                label={decision.giveWarning}
                variant="secondary"
                loading={warningBusy}
                disabled={warningBusy || warnedUser === null}
                onPress={() => void giveWarning()}
              />
            </View>
          ) : (
            <View accessibilityLiveRegion="polite" style={{ gap: spacing.xs }}>
              <Text style={[typography.body, { color: colors.text }]}>{decision.warningGiven}</Text>
              {effectsLines(effects, texts).map((line) => (
                <Text key={line} style={[typography.small, { color: colors.textMuted }]}>
                  {line}
                </Text>
              ))}
            </View>
          )}
        </Group>

        <View style={{ gap: spacing.md }}>
          <TextField
            label={decision.noteLabel}
            value={note}
            onChangeText={setNote}
            maxLength={DECISION_NOTE_MAX}
            multiline
            editable={closing === null}
            placeholder={decision.notePlaceholder}
          />
          {closeError ? (
            <Text accessibilityRole="alert" style={[typography.small, { color: colors.error }]}>
              {closeError}
            </Text>
          ) : null}
          <Button
            label={decision.resolve}
            variant="primary"
            loading={closing === 'RESOLVED'}
            disabled={!canDecide(note, closing !== null)}
            onPress={() => void close('RESOLVED')}
          />
          <Button
            label={decision.reject}
            variant="ghost"
            loading={closing === 'REJECTED'}
            disabled={!canDecide(note, closing !== null)}
            onPress={() => void close('REJECTED')}
          />
        </View>
      </View>
    </Card>
  );
}
