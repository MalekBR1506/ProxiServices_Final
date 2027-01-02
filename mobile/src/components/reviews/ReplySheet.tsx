import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Keyboard, Platform, ScrollView, Text, View } from 'react-native';

import { FormError } from '@/components/auth/FormError';
import { TextArea } from '@/components/booking/TextArea';
import { Button, Sheet } from '@/components/ui';
import type { ProviderReview } from '@/lib/providers';
import {
  REPLY_MAX,
  replyErrorMessage,
  replyProblem,
  sendReply,
  type ReplyAction,
} from '@/lib/review-reply';
import { useTheme } from '@/lib/theme';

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

export type ReplyTarget = Readonly<{ review: ProviderReview; action: ReplyAction }>;

// The form of a reply in a bottom sheet: one text of 2 to 500 characters, with a counter. `target` is
// the review that is answered (null while the sheet is closed); the form starts again at each opening
// (the key of the content is the review and the action).
export function ReplySheet({
  target,
  onClose,
  onSent,
}: Readonly<{
  target: ReplyTarget | null;
  onClose: () => void;
  onSent: (review: ProviderReview, action: ReplyAction) => void;
}>) {
  const { t } = useTranslation();
  const editing = target?.action === 'edit';
  return (
    <Sheet
      visible={target !== null}
      onClose={onClose}
      title={
        target === null
          ? undefined
          : editing
            ? t('reviewReply.sheetEditTitle')
            : t('reviewReply.sheetTitle', { name: target.review.authorName })
      }
      closeLabel={t('reviewReply.close')}
    >
      {target === null ? null : (
        <ReplyForm
          key={`${target.review.id}:${target.action}`}
          target={target}
          onCancel={onClose}
          onSent={onSent}
        />
      )}
    </Sheet>
  );
}

function ReplyForm({
  target,
  onCancel,
  onSent,
}: Readonly<{
  target: ReplyTarget;
  onCancel: () => void;
  onSent: (review: ProviderReview, action: ReplyAction) => void;
}>) {
  const { t } = useTranslation();
  const { colors, typography, spacing } = useTheme();
  const keyboardHeight = useKeyboardHeight();
  const [text, setText] = useState(target.review.reply ?? '');
  const [submitted, setSubmitted] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const problem = replyProblem(text);
  const fieldError = submitted && problem !== null ? t(`reviewReply.errors.${problem}`) : undefined;

  const send = async () => {
    if (busy) return;
    Keyboard.dismiss();
    setSubmitted(true);
    setFormError(null);
    if (problem !== null) return;
    setBusy(true);
    try {
      onSent(await sendReply(target.review.id, text, target.action), target.action);
    } catch (error) {
      setFormError(replyErrorMessage(error));
      setBusy(false);
    }
  };

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      contentContainerStyle={{ gap: spacing.lg, paddingBottom: spacing.lg + keyboardHeight }}
    >
      <Text style={[typography.small, { color: colors.textMuted }]} numberOfLines={3}>
        {`« ${target.review.comment} »`}
      </Text>
      <TextArea
        label={t('reviewReply.field')}
        placeholder={t('reviewReply.placeholder')}
        value={text}
        onChangeText={(value) => {
          setText(value);
          setFormError(null);
        }}
        maxLength={REPLY_MAX + 50}
        error={fieldError}
      />
      <Text
        accessibilityLabel={t('reviewReply.counterSpoken', {
          count: text.trim().length,
          max: REPLY_MAX,
        })}
        style={[typography.small, { color: colors.textMuted, textAlign: 'right' }]}
      >
        {`${text.trim().length}/${REPLY_MAX}`}
      </Text>
      <View style={{ gap: spacing.md }}>
        <FormError message={formError ?? undefined} />
        <Button
          label={target.action === 'edit' ? t('reviewReply.save') : t('reviewReply.send')}
          loading={busy}
          onPress={send}
        />
        <Button
          label={t('reviewReply.cancel')}
          variant="ghost"
          disabled={busy}
          onPress={onCancel}
        />
      </View>
    </ScrollView>
  );
}
