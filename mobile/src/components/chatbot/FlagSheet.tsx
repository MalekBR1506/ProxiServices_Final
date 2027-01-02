import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Button, Sheet } from '@/components/ui';
import { FLAG_REASONS, type FlagReasonValue } from '@/lib/flag-answer';
import { useTheme } from '@/lib/theme';

// The small menu of a long press on an answer: "Signaler cette réponse", then why it is wrong. The
// server needs a reason, so the user picks one of four; tapping it sends the flag, the menu stays open with
// a spinner on that button until the answer, then closes.
export function FlagSheet({
  visible,
  disabled,
  pending,
  onClose,
  onPick,
}: Readonly<{
  visible: boolean;
  disabled: boolean;
  // The reason that is being sent: its button shows a spinner (the others are disabled).
  pending: FlagReasonValue | null;
  onClose: () => void;
  onPick: (reason: FlagReasonValue) => void;
}>) {
  const { t } = useTranslation();
  const { spacing } = useTheme();

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t('chat.flag.title')}
      closeLabel={t('chat.flag.close')}
    >
      <View style={{ gap: spacing.sm }}>
        {FLAG_REASONS.map((reason) => (
          <Button
            key={reason.value}
            label={t(reason.labelKey)}
            variant="secondary"
            arrow={false}
            loading={pending === reason.value}
            disabled={disabled}
            onPress={() => onPick(reason.value)}
            testID={`chat-flag-${reason.value}`}
          />
        ))}
      </View>
    </Sheet>
  );
}
