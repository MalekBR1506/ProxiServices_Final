import Feather from '@expo/vector-icons/Feather';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Keyboard, Switch, Text, View } from 'react-native';

import { FormError } from '@/components/auth/FormError';
import { Button, Card, ErrorState, LoadingState, Select, useToast } from '@/components/ui';
import { textsWith } from '@/i18n/live';
import { useTheme } from '@/lib/theme';
import {
  dayName,
  formatMinutes,
  invalidWeekdays,
  isDirty,
  rowsFromAvailability,
  timeOptions,
  type DayRow,
  type Interval,
} from '@/lib/schedule';

import { calendarKeys, calendarStrings, saveAvailability, saveErrorMessage } from './calendar';
import { RefreshNotice } from './RefreshNotice';
import type { RemoteHook } from './useRemote';

// The weekly hours: one card per weekday (Monday first) with a switch and the start and end times in
// lists of 30 minutes, and one Save button that sends the whole week (PUT /api/provider/availability).
export function AvailabilitySection({
  availability,
}: Readonly<{ availability: RemoteHook<Interval[]> }>) {
  const { state } = availability;
  const { t } = useTranslation();
  const texts = textsWith(t, calendarKeys);
  return (
    <>
      <RefreshNotice message={availability.notice} />
      {state.status === 'loading' ? (
        <LoadingState variant="skeleton" rows={3} label={texts.loading} />
      ) : null}
      {state.status === 'error' ? (
        <ErrorState title={texts.errorTitle} message={state.message} onRetry={availability.retry} />
      ) : null}
      {state.status === 'ready' ? (
        // The key makes the editor start again from what the server has (after a save or a reload).
        <WeekEditor
          key={JSON.stringify(state.data)}
          saved={state.data}
          onSaved={availability.set}
        />
      ) : null}
    </>
  );
}

function WeekEditor({
  saved,
  onSaved,
}: Readonly<{ saved: readonly Interval[]; onSaved: (week: Interval[]) => void }>) {
  const { colors, typography, spacing } = useTheme();
  const { t } = useTranslation();
  const texts = textsWith(t, calendarKeys);
  const toast = useToast();
  const [rows, setRows] = useState<DayRow[]>(() => rowsFromAvailability(saved));
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const invalid = invalidWeekdays(rows);
  const dirty = isDirty(rows, saved);

  const change = (weekday: number, patch: Partial<DayRow>) => {
    setRows((current) =>
      current.map((row) => (row.weekday === weekday ? { ...row, ...patch } : row)),
    );
    setFormError(null);
  };

  const save = async () => {
    if (busy) return;
    Keyboard.dismiss();
    if (invalid.length > 0) {
      setFormError(texts.fixBeforeSaving);
      return;
    }
    setBusy(true);
    setFormError(null);
    try {
      const week = await saveAvailability(rows);
      toast.show(texts.saved, 'success');
      onSaved(week);
    } catch (error) {
      setFormError(saveErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: spacing.md }}>
      <Text style={[typography.small, { color: colors.textMuted }]}>{texts.hoursHint}</Text>
      {saved.length === 0 ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Feather name="info" size={spacing.lg} color={colors.textMuted} />
          <Text style={[typography.small, { color: colors.textMuted, flexShrink: 1 }]}>
            {texts.noHoursNotice}
          </Text>
        </View>
      ) : null}
      {rows.map((row) => (
        <DayCard
          key={row.weekday}
          row={row}
          problem={invalid.includes(row.weekday)}
          onChange={(patch) => change(row.weekday, patch)}
        />
      ))}
      <FormError message={formError ?? undefined} />
      {dirty ? (
        <Text
          accessibilityLiveRegion="polite"
          style={[typography.small, { color: colors.textMuted }]}
        >
          {texts.unsaved}
        </Text>
      ) : null}
      <Button
        label={texts.save}
        loading={busy}
        disabled={!dirty}
        onPress={save}
        testID="save-hours"
      />
    </View>
  );
}

function DayCard({
  row,
  problem,
  onChange,
}: Readonly<{ row: DayRow; problem: boolean; onChange: (patch: Partial<DayRow>) => void }>) {
  const { colors, typography, spacing } = useTheme();
  const { t } = useTranslation();
  const texts = textsWith(t, calendarKeys);
  const day = dayName(row.weekday, t);

  const startOptions = timeOptions('start', row.startMinute).map((minute) => ({
    value: String(minute),
    label: formatMinutes(minute),
  }));
  const endOptions = timeOptions('end', row.endMinute).map((minute) => ({
    value: String(minute),
    label: formatMinutes(minute),
  }));

  return (
    <Card testID={`day-${row.weekday}`}>
      <View style={{ gap: spacing.md }}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            minHeight: 48,
          }}
        >
          <View style={{ flex: 1 }}>
            <Text style={[typography.bodyStrong, { color: colors.text }]}>{day}</Text>
            <Text style={[typography.small, { color: colors.textMuted }]}>
              {row.enabled ? texts.open : texts.closed}
            </Text>
          </View>
          <Switch
            value={row.enabled}
            onValueChange={(enabled) => onChange({ enabled })}
            accessibilityLabel={`${day} : ${row.enabled ? texts.open : texts.closed}`}
            trackColor={{ false: colors.line, true: colors.primary }}
            thumbColor={colors.surface}
            testID={`switch-${row.weekday}`}
          />
        </View>
        {row.enabled ? (
          <>
            <View style={{ flexDirection: 'row', gap: spacing.md }}>
              <Select
                containerStyle={{ flex: 1 }}
                label={texts.from}
                sheetTitle={calendarStrings.startSheet(day, t)}
                closeLabel={texts.close}
                options={startOptions}
                value={String(row.startMinute)}
                onValueChange={(value) => onChange({ startMinute: Number(value) })}
              />
              <Select
                containerStyle={{ flex: 1 }}
                label={texts.to}
                sheetTitle={calendarStrings.endSheet(day, t)}
                closeLabel={texts.close}
                options={endOptions}
                value={String(row.endMinute)}
                onValueChange={(value) => onChange({ endMinute: Number(value) })}
              />
            </View>
            {problem ? (
              <View
                accessibilityRole="alert"
                style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}
              >
                <Feather name="alert-circle" size={spacing.lg} color={colors.error} />
                <Text style={[typography.small, { color: colors.error, flexShrink: 1 }]}>
                  {texts.endAfterStart}
                </Text>
              </View>
            ) : null}
          </>
        ) : null}
      </View>
    </Card>
  );
}
