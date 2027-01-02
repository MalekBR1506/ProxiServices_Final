import { ScrollView } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Chip } from '@/components/ui';
import { useTheme } from '@/lib/theme';

type QuickRepliesProps = Readonly<{
  replies: readonly string[];
  // While a message is being sent: a second tap does nothing.
  disabled: boolean;
  onPick: (text: string) => void;
}>;

// A row of ready-made messages above the chat input. A tap sends the message at once.
export function QuickReplies({ replies, disabled, onPick }: QuickRepliesProps) {
  const { spacing } = useTheme();
  const { t } = useTranslation();
  if (replies.length === 0) return null;

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      // A tap on a chip must not only close the keyboard.
      keyboardShouldPersistTaps="handled"
      // Without it the row takes the free height of the screen.
      style={{ flexGrow: 0 }}
      contentContainerStyle={{
        gap: spacing.sm,
        paddingHorizontal: spacing.page,
        // Room for the touch area of the chips, which is taller than they look.
        paddingVertical: spacing.sm,
      }}
    >
      {replies.map((reply) => (
        <Chip
          key={reply}
          label={reply}
          accessibilityHint={t('quickReplies.hint')}
          onPress={disabled ? undefined : () => onPick(reply)}
        />
      ))}
    </ScrollView>
  );
}
