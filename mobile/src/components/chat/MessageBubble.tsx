import { Text, View } from 'react-native';

import { bubbleAccessibilityLabel, isRtlText, messageTime, type ChatMessage } from '@/lib/chat';
import { useTheme } from '@/lib/theme';

// One message: mine on the end side in olive, theirs on the start side on cream. An Arabic message is
// written right to left, whatever the language of the app.
export function MessageBubble({
  message,
  mine,
  partner,
  now,
}: Readonly<{ message: ChatMessage; mine: boolean; partner: string; now: Date }>) {
  const { colors, typography, spacing, radius } = useTheme();
  const rtl = isRtlText(message.text);
  const color = mine ? colors.onPrimary : colors.text;

  return (
    <View
      accessible
      accessibilityLabel={bubbleAccessibilityLabel(message, mine, partner, now)}
      testID={`message-${message.id}`}
      style={{
        alignSelf: mine ? 'flex-end' : 'flex-start',
        maxWidth: '82%',
        paddingHorizontal: spacing.lg,
        paddingVertical: spacing.sm,
        borderRadius: radius.dayChip,
        backgroundColor: mine ? colors.primary : colors.surface,
      }}
    >
      <Text
        style={[
          typography.body,
          { color, writingDirection: rtl ? 'rtl' : 'ltr', textAlign: rtl ? 'right' : 'left' },
        ]}
      >
        {message.text}
      </Text>
      <Text
        style={[
          typography.tiny,
          { color: mine ? colors.onPrimary : colors.textMuted, alignSelf: 'flex-end' },
        ]}
      >
        {messageTime(message.createdAt, now)}
      </Text>
    </View>
  );
}
