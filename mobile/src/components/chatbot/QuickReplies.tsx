import { useTranslation } from 'react-i18next';
import { I18nManager, Pressable, Text, View } from 'react-native';

import { chatPalette } from '@/components/chatbot/chat-palette';
import { isRtlText } from '@/lib/chatbot';
import { minTouchTarget, useTheme } from '@/lib/theme';

// The quick replies of the assistant (0 to 4 short answers, in the language of the conversation): one
// tap sends the text as the next message. Arabic chips start on the right, like the text.
export function QuickReplies({
  replies,
  onPick,
}: Readonly<{ replies: readonly string[]; onPick: (text: string) => void }>) {
  const { t } = useTranslation();
  const { colors, isDark, typography, spacing, radius } = useTheme();
  const palette = chatPalette(colors, isDark);
  if (replies.length === 0) return null;

  // A row starts on the right in an RTL layout; Arabic chips in an LTR layout need it reversed.
  const reversed = isRtlText(replies.join(' ')) !== I18nManager.isRTL;

  return (
    <View
      accessibilityLabel={t('chat.quickReplies')}
      testID="chat-quick-replies"
      style={{
        flexDirection: reversed ? 'row-reverse' : 'row',
        flexWrap: 'wrap',
        gap: spacing.sm,
      }}
    >
      {replies.map((reply) => (
        <Pressable
          key={reply}
          accessibilityRole="button"
          accessibilityLabel={reply}
          onPress={() => onPick(reply)}
          testID="chat-quick-reply"
          style={({ pressed }) => ({
            minHeight: minTouchTarget,
            maxWidth: '100%',
            justifyContent: 'center',
            paddingHorizontal: spacing.lg,
            paddingVertical: spacing.sm,
            borderRadius: radius.full,
            borderWidth: 1,
            borderColor: palette.chipBorder,
            backgroundColor: palette.chipBackground,
            opacity: pressed ? 0.85 : 1,
          })}
        >
          <Text
            style={[
              typography.bodyStrong,
              {
                color: palette.chipText,
                writingDirection: isRtlText(reply) ? 'rtl' : 'ltr',
              },
            ]}
          >
            {reply}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}
