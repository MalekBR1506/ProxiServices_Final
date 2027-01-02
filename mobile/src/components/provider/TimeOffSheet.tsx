import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Keyboard, Platform, ScrollView, View } from 'react-native';

import { FormError } from '@/components/auth/FormError';
import { Button, Select, Sheet, TextField } from '@/components/ui';
import { textsWith } from '@/i18n/live';
import { dayLabel, daysFrom, tunisDate } from '@/lib/schedule';
import type { TimeOff } from '@/lib/schedule';
import { useTheme } from '@/lib/theme';

import {
  buildTimeOffBody,
  calendarKeys,
  createTimeOff,
  DAYS_AHEAD,
  describeTimeOffFailure,
  EMPTY_TIME_OFF,
  REASON_MAX,
  validateTimeOff,
  type TimeOffErrors,
  type TimeOffValues,
} from './calendar';

// The height of the keyboard while it is open, so the sheet can leave room for it.
function useKeyboardHeight(): number {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const show = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hide = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const onShow = Keyboard.addListener(show, (event) => setHeight(event.endCoordinates.height));
    const onHide = Keyboard.addListener(hide, () => setHeight(0));
    return () => {
      onShow.remove();
      onHide.remove();
    };
  }, []);
  return height;
}

// The form of a day off in a bottom sheet: the first and the last day (lists of the next days, days in
// Tunis) and an optional reason. It is always whole days: from midnight of the first day to midnight
// after the last day. The form starts again at each opening (`openId` is the key of the content).
export function TimeOffSheet({
  visible,
  openId,
  onClose,
  onAdded,
}: Readonly<{
  visible: boolean;
  openId: number;
  onClose: () => void;
  onAdded: (created: TimeOff) => void;
}>) {
  const { t } = useTranslation();
  const texts = textsWith(t, calendarKeys);
  return (
    <Sheet visible={visible} onClose={onClose} title={texts.offAddTitle} closeLabel={texts.close}>
      <TimeOffForm key={openId} onCancel={onClose} onAdded={onAdded} />
    </Sheet>
  );
}

function TimeOffForm({
  onCancel,
  onAdded,
}: Readonly<{ onCancel: () => void; onAdded: (created: TimeOff) => void }>) {
  const { spacing } = useTheme();
  const { t } = useTranslation();
  const texts = textsWith(t, calendarKeys);
  const keyboardHeight = useKeyboardHeight();
  const [values, setValues] = useState<TimeOffValues>(EMPTY_TIME_OFF);
  const [submitted, setSubmitted] = useState(false);
  const [serverErrors, setServerErrors] = useState<TimeOffErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // The days offered: from today in Tunis, for DAYS_AHEAD days.
  const [days] = useState(() => daysFrom(tunisDate(new Date()), DAYS_AHEAD));

  const localErrors = validateTimeOff(values);
  const errors: TimeOffErrors = submitted ? { ...serverErrors, ...localErrors } : serverErrors;

  const update = (patch: Partial<TimeOffValues>) => {
    setValues((current) => ({ ...current, ...patch }));
    setServerErrors({});
    setFormError(null);
  };

  // Choosing the first day also sets the last one when it is empty or before it: one day is the usual case.
  const chooseFirst = (day: string) => {
    const last = values.lastDay;
    update({ firstDay: day, lastDay: last === null || last < day ? day : last });
  };

  const options = (from: string | null) =>
    days
      .filter((day) => from === null || day >= from)
      .map((day) => ({ value: day, label: dayLabel(day, t) }));

  const save = async () => {
    if (busy) return;
    Keyboard.dismiss();
    setSubmitted(true);
    setFormError(null);
    if (Object.keys(localErrors).length > 0) return;
    setBusy(true);
    try {
      onAdded(await createTimeOff(buildTimeOffBody(values)));
    } catch (error) {
      const failure = describeTimeOffFailure(error);
      setServerErrors(failure.fields);
      setFormError(failure.form);
      setBusy(false);
    }
  };

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      contentContainerStyle={{ gap: spacing.lg, paddingBottom: spacing.lg + keyboardHeight }}
    >
      <Select
        label={texts.offFirstDay}
        sheetTitle={texts.offFirstSheet}
        closeLabel={texts.close}
        placeholder={texts.offDayPlaceholder}
        options={options(null)}
        value={values.firstDay}
        onValueChange={chooseFirst}
        error={errors.firstDay}
      />
      <Select
        label={texts.offLastDay}
        sheetTitle={texts.offLastSheet}
        closeLabel={texts.close}
        placeholder={texts.offDayPlaceholder}
        options={options(values.firstDay)}
        value={values.lastDay}
        onValueChange={(day) => update({ lastDay: day })}
        error={errors.lastDay}
      />
      <TextField
        label={texts.offReason}
        placeholder={texts.offReasonPlaceholder}
        value={values.reason}
        onChangeText={(text) => update({ reason: text })}
        error={errors.reason}
        maxLength={REASON_MAX + 20}
      />
      <View style={{ gap: spacing.md }}>
        <FormError message={formError ?? undefined} />
        <Button label={texts.offSave} loading={busy} onPress={save} />
        <Button label={texts.offCancel} variant="ghost" disabled={busy} onPress={onCancel} />
      </View>
    </ScrollView>
  );
}
