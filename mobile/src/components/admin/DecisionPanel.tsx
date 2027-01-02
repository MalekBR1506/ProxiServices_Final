import { useState } from 'react';
import { Text, View } from 'react-native';

import { Button, Card, Chip, TextField, useToast } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import {
  canDecide,
  decisionBody,
  decisionPath,
  DECISION_REASON_MAX,
  needsPerson,
  OUTCOMES,
  readEffects,
  reasonIsLongEnough,
  userIdOf,
  type Evidence,
  type EvidenceReport,
  type Outcome,
  type Side,
  type WarningEffects,
} from '@/lib/evidence';
import { isClosed } from '@/lib/reports';
import { useTheme } from '@/lib/theme';

import type { EvidenceTexts } from './evidence-strings';
import { actionError, dateOrNotAvailable, effectsLines } from './evidence-view';

// The decision on a report, under its evidence (task R33, with the rules of #155): the admin chooses an
// outcome (no action, warning, goodwill gesture, suspension), the person for a warning or a suspension,
// and writes the reason both people will receive. ONE call, POST /api/admin/reports/{id}/decision: the
// server closes the report, gives the warning, writes the admin log and notifies both people.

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
  // Called once the decision is saved (the screen goes back to the reports).
  onClosed: () => void;
}>) {
  const { colors, typography, spacing } = useTheme();
  const toast = useToast();
  const { decision } = texts;
  const reportCase = evidence.case;
  // By default the person the report is about (the respondent of the case file).
  const [who, setWho] = useState<Side>(reportCase?.respondent.side ?? 'PROVIDER');
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [effects, setEffects] = useState<WarningEffects | null>(null);

  const decided = reportCase?.decision ?? null;
  if (isClosed(report.status) || decided !== null) {
    return (
      <Card>
        <View style={{ gap: spacing.sm }}>
          <Text accessibilityRole="header" style={[typography.heading, { color: colors.text }]}>
            {decision.title}
          </Text>
          <Text style={[typography.body, { color: colors.textMuted }]}>{decision.closed}</Text>
          {decided?.outcome ? (
            <Text style={[typography.bodyStrong, { color: colors.text }]}>
              {decision.decided.replace('{outcome}', decision.outcomes[decided.outcome])}
            </Text>
          ) : null}
          {decided?.reason ? (
            <Text style={[typography.body, { color: colors.text }]}>{decided.reason}</Text>
          ) : null}
          {decided?.at ? (
            <Text style={[typography.small, { color: colors.textMuted }]}>
              {decision.decidedOn.replace('{date}', dateOrNotAvailable(decided.at, texts))}
            </Text>
          ) : null}
        </View>
      </Card>
    );
  }

  const userId = userIdOf(evidence, who);
  const draft = { outcome, reason, userId };
  const showReasonError = reason.trim() !== '' && !reasonIsLongEnough(reason);

  const save = async () => {
    if (outcome === null || !canDecide(draft, busy)) return;
    setBusy(true);
    setError('');
    try {
      const body = await api.post<unknown>(
        decisionPath(report.id),
        decisionBody(outcome, reason, userId),
      );
      const result = readEffects(body);
      toast.show(decision.closedToast, 'success');
      if (result !== null && effectsLines(result, texts).length > 0) {
        // Show what the server applied (suspension, lower ranking...) before going back.
        setEffects(result);
        setBusy(false);
        return;
      }
      onClosed();
    } catch (caught) {
      setError(actionError(codeOf(caught), texts));
      setBusy(false);
    }
  };

  if (effects !== null) {
    return (
      <Card>
        <View accessibilityLiveRegion="polite" style={{ gap: spacing.sm }}>
          <Text accessibilityRole="header" style={[typography.heading, { color: colors.text }]}>
            {decision.closedToast}
          </Text>
          {effectsLines(effects, texts).map((line) => (
            <Text key={line} style={[typography.body, { color: colors.text }]}>
              {line}
            </Text>
          ))}
          <Button label={texts.back} variant="primary" onPress={onClosed} />
        </View>
      </Card>
    );
  }

  const sides: Side[] = ['CLIENT', 'PROVIDER'];

  return (
    <Card>
      <View style={{ gap: spacing.lg }}>
        <Text accessibilityRole="header" style={[typography.heading, { color: colors.text }]}>
          {decision.title}
        </Text>

        <View style={{ gap: spacing.sm }}>
          <Text style={[typography.bodyStrong, { color: colors.text }]}>
            {decision.outcomeLabel}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
            {OUTCOMES.map((item) => (
              <Chip
                key={item}
                label={decision.outcomes[item]}
                selected={outcome === item}
                onPress={() => setOutcome(item)}
              />
            ))}
          </View>
          {outcome === null ? null : (
            <Text
              accessibilityLiveRegion="polite"
              style={[typography.small, { color: colors.textMuted }]}
            >
              {decision.outcomeHelp[outcome]}
            </Text>
          )}
        </View>

        {outcome !== null && needsPerson(outcome) ? (
          <View style={{ gap: spacing.sm }}>
            <Text style={[typography.bodyStrong, { color: colors.text }]}>{decision.who}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
              {sides.map((side) => (
                <Chip
                  key={side}
                  label={texts.sides[side]}
                  selected={who === side}
                  onPress={() => setWho(side)}
                />
              ))}
            </View>
            {userId === null ? (
              <Text style={[typography.small, { color: colors.textMuted }]}>{decision.noUser}</Text>
            ) : null}
          </View>
        ) : null}

        <View style={{ gap: spacing.md }}>
          <TextField
            label={decision.reasonLabel}
            value={reason}
            onChangeText={setReason}
            maxLength={DECISION_REASON_MAX}
            multiline
            editable={!busy}
            placeholder={decision.reasonPlaceholder}
            accessibilityHint={decision.reasonHelp}
            error={showReasonError ? decision.reasonTooShort : undefined}
          />
          <Text style={[typography.small, { color: colors.textMuted }]}>{decision.reasonHelp}</Text>
          {error ? (
            <Text accessibilityRole="alert" style={[typography.small, { color: colors.error }]}>
              {error}
            </Text>
          ) : null}
          <Button
            label={decision.submit}
            variant="primary"
            loading={busy}
            disabled={!canDecide(draft, busy)}
            onPress={() => void save()}
          />
        </View>
      </View>
    </Card>
  );
}
