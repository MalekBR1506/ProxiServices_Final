import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';

import { chatPalette } from '@/components/chatbot/chat-palette';
import { isRtlText, type ChatMessage } from '@/lib/chatbot';
import { useTheme } from '@/lib/theme';

// One bubble of the assistant screen. The client speaks on the right, the assistant on the left; the
// colours follow the app theme (chat-palette.ts): olive and cream on the light screen, cream and
// translucent on the deep olive screen of dark mode.
export function MessageBubble({
  message,
  onLongPress,
  longPressLabel,
}: Readonly<{
  message: ChatMessage;
  // A long press opens the menu "Signaler cette réponse" (assistant bubbles only).
  onLongPress?: () => void;
  longPressLabel?: string;
}>) {
  const { t } = useTranslation();
  const { colors, isDark, typography, spacing, radius } = useTheme();
  const palette = chatPalette(colors, isDark);
  const mine = message.role === 'user';
  // A message in Arabic letters is read from right to left, whatever the language of the app.
  const rtl = isRtlText(message.text);

  const Root = onLongPress !== undefined && !mine ? Pressable : View;
  const flaggable =
    onLongPress !== undefined && !mine
      ? {
          onLongPress,
          accessibilityActions: [{ name: 'longpress', label: longPressLabel }],
          onAccessibilityAction: onLongPress,
        }
      : {};

  return (
    <Root
      accessible
      accessibilityLabel={t('chat.bubble.said', {
        who: t(mine ? 'chat.bubble.you' : 'chat.bubble.assistant'),
        text: message.text,
      })}
      testID={`chat-bubble-${message.id}`}
      {...flaggable}
      style={[
        {
          maxWidth: '82%',
          paddingVertical: spacing.md,
          paddingHorizontal: spacing.lg,
          borderRadius: radius.quote,
        },
        mine
          ? {
              alignSelf: 'flex-end',
              backgroundColor: palette.mineBubble,
              borderBottomEndRadius: spacing.xs,
            }
          : {
              alignSelf: 'flex-start',
              backgroundColor: palette.botBubble,
              borderWidth: 1,
              borderColor: palette.botBubbleBorder,
              borderBottomStartRadius: spacing.xs,
            },
      ]}
    >
      <Text
        style={[
          typography.body,
          {
            color: mine ? palette.mineText : palette.botText,
            writingDirection: rtl ? 'rtl' : 'ltr',
            textAlign: rtl ? 'right' : 'left',
          },
        ]}
      >
        {message.text}
      </Text>
    </Root>
  );
}
