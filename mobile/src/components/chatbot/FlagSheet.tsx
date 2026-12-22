import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Button, Sheet } from '@/components/ui';
import { FLAG_REASONS, type FlagReasonValue } from '@/lib/flag-answer';
import { useTheme } from '@/lib/theme';

// The small menu of a long press on an answer: "Signaler cette réponse", then why it is wrong. The
// server needs a reason, so the user picks one of four; tapping it sends the flag and closes the menu.
export function FlagSheet({
  visible,
  disabled,
  onClose,
  onPick,
}: Readonly<{
  visible: boolean;
  disabled: boolean;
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
            disabled={disabled}
            onPress={() => onPick(reason.value)}
            testID={`chat-flag-${reason.value}`}
          />
        ))}
      </View>
    </Sheet>
  );
}
