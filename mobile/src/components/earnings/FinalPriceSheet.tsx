import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';

import { useKeyboardHeight } from '@/components/earnings/useKeyboardHeight';
import { Button, Sheet, TextField } from '@/components/ui';
import { finalPriceView, parseFinalPrice } from '@/lib/final-price';
import { useTheme } from '@/lib/theme';

// "Prix final de l'intervention": the sheet that asks the provider for the price of the job when they
// press "Terminer". The field is in dinars (decimals allowed: 85,500), prefilled with the price of the
// quote when there is one. "Confirmer et terminer" calls onConfirm(finalPriceMillimes) and shows a
// spinner until it is done; "Annuler" closes the sheet. The form is rebuilt each time the sheet opens
// (`openId` is the key of the content), so it never keeps what was typed before.
//
// Used by BookingActions: open it on "Terminer" instead of the plain confirmation, and send the amount
// with the status call (see C:\dev\reviews\i22-final-price.md).
export function FinalPriceSheet({
  visible,
  openId,
  quoteText,
  onClose,
  onConfirm,
}: Readonly<{
  visible: boolean;
  openId: number;
  // The price of the quote to prefill (lib/final-price.ts quoteFieldText), or null.
  quoteText?: string | null;
  onClose: () => void;
  // Called with the price in millimes. It may return a promise: the button spins until it ends.
  onConfirm: (finalPriceMillimes: number) => void | Promise<void>;
}>) {
  const { t } = useTranslation();
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t('finalPrice.title')}
      closeLabel={t('finalPrice.close')}
    >
      <FinalPriceForm
        key={openId}
        quoteText={quoteText ?? ''}
        onCancel={onClose}
        onConfirm={onConfirm}
      />
    </Sheet>
  );
}

function FinalPriceForm({
  quoteText,
  onCancel,
  onConfirm,
}: Readonly<{
  quoteText: string;
  onCancel: () => void;
  onConfirm: (finalPriceMillimes: number) => void | Promise<void>;
}>) {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const keyboardHeight = useKeyboardHeight();
  const [text, setText] = useState(quoteText);
  const [showError, setShowError] = useState(false);
  const [sending, setSending] = useState(false);
  const view = finalPriceView(text, showError, sending);

  const confirm = () => {
    const result = parseFinalPrice(text);
    if (!result.ok) {
      setShowError(true);
      return;
    }
    if (sending) return;
    setSending(true);
    void Promise.resolve(onConfirm(result.millimes)).finally(() => setSending(false));
  };

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      contentContainerStyle={{ gap: spacing.lg, paddingBottom: spacing.lg + keyboardHeight }}
    >
      <TextField
        label={t('finalPrice.label')}
        placeholder={t('finalPrice.placeholder')}
        value={text}
        onChangeText={setText}
        onBlur={() => setShowError(text.trim() !== '')}
        keyboardType="decimal-pad"
        inputMode="decimal"
        returnKeyType="done"
        onSubmitEditing={confirm}
        maxLength={12}
        editable={!sending}
        autoFocus
        error={view.error === null ? undefined : t(`finalPrice.errors.${view.error}`)}
        accessibilityHint={t('finalPrice.hint')}
        testID="final-price-input"
      />
      <View style={{ gap: spacing.sm }}>
        <Button
          label={t('finalPrice.confirm')}
          variant="primary"
          loading={view.confirmLoading}
          disabled={view.confirmDisabled}
          onPress={confirm}
          testID="final-price-confirm"
        />
        <Button
          label={t('finalPrice.cancel')}
          variant="ghost"
          disabled={view.cancelDisabled}
          onPress={onCancel}
          testID="final-price-cancel"
        />
      </View>
    </ScrollView>
  );
}
