import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, Text, View } from 'react-native';

import { useKeyboardHeight } from '@/components/earnings/useKeyboardHeight';
import { Button, SegmentedControl, Sheet, TextField } from '@/components/ui';
import {
  ESTIMATE_NOTE_MAX,
  parseEstimate,
  type EstimateForm,
  type EstimateInput,
  type EstimateMode,
} from '@/lib/estimate';
import { useTheme } from '@/lib/theme';

// "Estimation du prix": the sheet a provider fills when they accept a request. One price or a
// "fourchette" (a range), in dinars (decimals allowed), and a short note for the client. "Accepter avec
// cette estimation" calls onConfirm(estimate) and spins until it is done. The form is rebuilt each time
// the sheet opens (`openId` is the key of the content), so it never keeps what was typed before.
//
// Used by the screens that accept a request (BookingActions, RequestCard): open it on "Accepter" and send
// `acceptBody(estimate)` (lib/estimate.ts) with the status call.
export function EstimateSheet({
  visible,
  openId,
  onClose,
  onConfirm,
}: Readonly<{
  visible: boolean;
  openId: number;
  onClose: () => void;
  // Called with the estimate (millimes). It may return a promise: the button spins until it ends.
  onConfirm: (estimate: EstimateInput) => void | Promise<void>;
}>) {
  const { t } = useTranslation();
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t('estimate.sheet.title')}
      closeLabel={t('estimate.sheet.close')}
    >
      <EstimateFormBody key={openId} onCancel={onClose} onConfirm={onConfirm} />
    </Sheet>
  );
}

const EMPTY: EstimateForm = { mode: 'single', min: '', max: '', note: '' };

function EstimateFormBody({
  onCancel,
  onConfirm,
}: Readonly<{
  onCancel: () => void;
  onConfirm: (estimate: EstimateInput) => void | Promise<void>;
}>) {
  const { t } = useTranslation();
  const { colors, typography, spacing } = useTheme();
  const keyboardHeight = useKeyboardHeight();
  const [form, setForm] = useState<EstimateForm>(EMPTY);
  const [showError, setShowError] = useState(false);
  const [sending, setSending] = useState(false);

  const result = parseEstimate(form);
  const error = showError && !result.ok ? result : null;
  const change = (patch: Partial<EstimateForm>) =>
    setForm((previous) => ({ ...previous, ...patch }));

  const confirm = () => {
    if (!result.ok) {
      setShowError(true);
      return;
    }
    if (sending) return;
    setSending(true);
    void Promise.resolve(onConfirm(result.estimate)).finally(() => setSending(false));
  };

  const errorText = (field: 'min' | 'max') =>
    error?.field === field ? t(`estimate.sheet.errors.${error.error}`) : undefined;

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      contentContainerStyle={{ gap: spacing.lg, paddingBottom: spacing.lg + keyboardHeight }}
    >
      <Text style={[typography.body, { color: colors.textMuted }]}>
        {t('estimate.sheet.intro')}
      </Text>
      <SegmentedControl<EstimateMode>
        options={[
          { value: 'single', label: t('estimate.sheet.single') },
          { value: 'range', label: t('estimate.sheet.range') },
        ]}
        value={form.mode}
        onChange={(mode) => change({ mode })}
        accessibilityLabel={t('estimate.sheet.mode')}
        testID="estimate-mode"
      />
      <TextField
        label={t(form.mode === 'single' ? 'estimate.sheet.singleLabel' : 'estimate.sheet.minLabel')}
        placeholder={t('estimate.sheet.placeholder')}
        value={form.min}
        onChangeText={(min) => change({ min })}
        keyboardType="decimal-pad"
        inputMode="decimal"
        returnKeyType="next"
        maxLength={12}
        editable={!sending}
        autoFocus
        error={errorText('min')}
        accessibilityHint={t('estimate.sheet.hint')}
        testID="estimate-min"
      />
      {form.mode === 'range' ? (
        <TextField
          label={t('estimate.sheet.maxLabel')}
          placeholder={t('estimate.sheet.placeholder')}
          value={form.max}
          onChangeText={(max) => change({ max })}
          keyboardType="decimal-pad"
          inputMode="decimal"
          returnKeyType="next"
          maxLength={12}
          editable={!sending}
          error={errorText('max')}
          accessibilityHint={t('estimate.sheet.hint')}
          testID="estimate-max"
        />
      ) : null}
      <View style={{ gap: spacing.xs }}>
        <TextField
          label={t('estimate.sheet.noteLabel')}
          placeholder={t('estimate.sheet.notePlaceholder')}
          value={form.note}
          onChangeText={(note) => change({ note })}
          maxLength={ESTIMATE_NOTE_MAX}
          multiline
          editable={!sending}
          testID="estimate-note"
        />
        <Text style={[typography.small, { color: colors.textMuted }]}>
          {t('estimate.sheet.noteCount', { count: form.note.length, max: ESTIMATE_NOTE_MAX })}
        </Text>
      </View>
      <View style={{ gap: spacing.sm }}>
        <Button
          label={t('estimate.sheet.confirm')}
          variant="primary"
          loading={sending}
          disabled={sending}
          onPress={confirm}
          testID="estimate-confirm"
        />
        <Button
          label={t('estimate.sheet.cancel')}
          variant="ghost"
          disabled={sending}
          onPress={onCancel}
          testID="estimate-cancel"
        />
      </View>
    </ScrollView>
  );
}
