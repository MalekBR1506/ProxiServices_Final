import { useEffect, useState } from 'react';
import { Keyboard, Platform, ScrollView, View } from 'react-native';

import { FormError } from '@/components/auth/FormError';
import { Button, Sheet, TextField, useToast } from '@/components/ui';
import { useTheme } from '@/lib/theme';

import {
  createTradeRequest,
  sendErrorMessage,
  tradeRequestStrings,
  TRADE_TEXT_MAX,
  validateTradeText,
} from './trade-requests';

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

// "Autre": one text field, "Quel est votre métier ?". It sends the request and closes with the toast
// "Demande envoyée". The form starts again at each opening (`openId` is the key of the content).
export function TradeRequestSheet({
  visible,
  openId,
  onClose,
}: Readonly<{ visible: boolean; openId: number; onClose: () => void }>) {
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={tradeRequestStrings.sheetTitle}
      closeLabel={tradeRequestStrings.close}
    >
      <TradeRequestForm key={openId} onClose={onClose} />
    </Sheet>
  );
}

function TradeRequestForm({ onClose }: Readonly<{ onClose: () => void }>) {
  const { spacing } = useTheme();
  const toast = useToast();
  const keyboardHeight = useKeyboardHeight();
  const [text, setText] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const localError = validateTradeText(text);
  const fieldError = serverError ?? (submitted ? localError : null);

  const change = (value: string) => {
    setText(value);
    setServerError(null);
    setFormError(null);
  };

  const send = async () => {
    if (busy) return;
    Keyboard.dismiss();
    setSubmitted(true);
    setFormError(null);
    if (localError !== null) return;
    setBusy(true);
    try {
      await createTradeRequest(text);
      toast.show(tradeRequestStrings.sent, 'success');
      onClose();
    } catch (error) {
      const message = sendErrorMessage(error);
      // The two answers about the text itself belong to the field; anything else is a form error.
      if (
        message === tradeRequestStrings.alreadyInList ||
        message === tradeRequestStrings.alreadyPending
      ) {
        setServerError(message);
      } else {
        setFormError(message);
      }
      setBusy(false);
    }
  };

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      contentContainerStyle={{ gap: spacing.lg, paddingBottom: spacing.lg + keyboardHeight }}
    >
      <TextField
        label={tradeRequestStrings.fieldLabel}
        placeholder={tradeRequestStrings.fieldPlaceholder}
        value={text}
        onChangeText={change}
        error={fieldError ?? undefined}
        maxLength={TRADE_TEXT_MAX + 20}
        autoFocus
        returnKeyType="send"
        onSubmitEditing={send}
      />
      <View style={{ gap: spacing.md }}>
        <FormError message={formError ?? undefined} />
        <Button label={tradeRequestStrings.send} loading={busy} onPress={send} />
        <Button
          label={tradeRequestStrings.cancel}
          variant="ghost"
          disabled={busy}
          onPress={onClose}
        />
      </View>
    </ScrollView>
  );
}
