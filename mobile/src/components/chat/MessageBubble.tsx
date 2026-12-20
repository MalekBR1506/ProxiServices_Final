import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import {
  bubbleAccessibilityLabel,
  isRtlText,
  messageTime,
  seenText,
  type ChatMessage,
} from '@/lib/chat';
import { useTheme } from '@/lib/theme';

// One message: mine on the end side in olive, theirs on the start side on cream. An Arabic message is
// written right to left, whatever the language of the app. With `seenAt`, "Vu" is written under it,
// and a long press adds the time it was read.
export function MessageBubble({
  message,
  mine,
  partner,
  now,
  seenAt = null,
}: Readonly<{
  message: ChatMessage;
  mine: boolean;
  partner: string;
  now: Date;
  seenAt?: string | null;
}>) {
  const { colors, typography, spacing, radius } = useTheme();
  const [withTime, setWithTime] = useState(false);
  const rtl = isRtlText(message.text);
  const color = mine ? colors.onPrimary : colors.text;
  const label = bubbleAccessibilityLabel(message, mine, partner, now);
  const Bubble = seenAt ? Pressable : View;

  return (
    <View style={{ alignItems: mine ? 'flex-end' : 'flex-start', gap: spacing.xs }}>
      <Bubble
        accessible
        // A screen reader reads the time at once: no long press to find.
        accessibilityLabel={seenAt ? `${label}. ${seenText(seenAt, true, now)}` : label}
        onLongPress={seenAt ? () => setWithTime((shown) => !shown) : undefined}
        testID={`message-${message.id}`}
        style={{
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
      </Bubble>
      {seenAt ? (
        <Text
          // Already part of the label of the bubble.
          accessibilityElementsHidden
          importantForAccessibility="no"
          style={[typography.tiny, { color: colors.textMuted }]}
        >
          {seenText(seenAt, withTime, now)}
        </Text>
      ) : null}
    </View>
  );
}
