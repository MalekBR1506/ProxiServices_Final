import Feather from '@expo/vector-icons/Feather';
import { useRef } from 'react';
import { Pressable, Text, View } from 'react-native';
import ReanimatedSwipeable, {
  type SwipeableMethods,
} from 'react-native-gesture-handler/ReanimatedSwipeable';
import { useTranslation } from 'react-i18next';

import {
  bubbleAccessibilityLabel,
  isRtlText,
  messageTime,
  seenText,
  type ChatMessage,
} from '@/lib/chat';
import { useTheme } from '@/lib/theme';

// One message: mine on the end side in olive, theirs on the start side on cream. An Arabic message is
// written right to left, whatever the language of the app. Mine carry one tick when the server has it,
// two when it was read. A swipe to the right answers it, a long press opens
// its menu.
export function MessageBubble({
  message,
  mine,
  partner,
  userId,
  now,
  read,
  seenAt,
  highlighted,
  onReply,
  onShowOriginal,
  onMenu,
  onCopy,
  onDelete,
}: Readonly<{
  message: ChatMessage;
  mine: boolean;
  partner: string;
  userId: string;
  now: Date;
  read: boolean;
  // When the last message was read, for screen readers.
  seenAt: string | null;
  highlighted: boolean;
  onReply?: () => void;
  onShowOriginal?: () => void;
  // The long press; the three others are the same actions for screen readers.
  onMenu: () => void;
  onCopy: () => void;
  onDelete: () => void;
}>) {
  const { t } = useTranslation();
  const { colors, typography, spacing, radius } = useTheme();
  const swipe = useRef<SwipeableMethods>(null);
  const rtl = isRtlText(message.text);
  const color = mine ? colors.onPrimary : colors.text;
  const quote = message.replyTo;
  const quoteName = quote?.senderId === userId ? t('chat.you') : partner;

  let status = '';
  if (mine) {
    if (seenAt) status = seenText(seenAt, true, now);
    else status = read ? seenText('', false, now) : t('chat.sent');
  }
  const label = [
    quote ? t('chat.quote', { name: quoteName, text: quote.text }) : '',
    bubbleAccessibilityLabel(message, mine, partner, now),
    status,
  ]
    .filter(Boolean)
    .join('. ');

  const actions = [
    ...(onReply ? [{ name: 'reply', label: t('chat.reply') }] : []),
    { name: 'copy', label: t('chat.copy') },
    { name: 'delete', label: t('chat.delete') },
    ...(onShowOriginal ? [{ name: 'original', label: t('chat.showOriginal') }] : []),
  ];

  const bubble = (
    <View style={{ alignItems: mine ? 'flex-end' : 'flex-start' }}>
      <Pressable
        accessible
        accessibilityLabel={label}
        accessibilityActions={actions}
        onAccessibilityAction={({ nativeEvent }) => {
          if (nativeEvent.actionName === 'reply') onReply?.();
          if (nativeEvent.actionName === 'copy') onCopy();
          if (nativeEvent.actionName === 'delete') onDelete();
          if (nativeEvent.actionName === 'original') onShowOriginal?.();
        }}
        onLongPress={onMenu}
        testID={`message-${message.id}`}
        style={{
          maxWidth: '82%',
          gap: spacing.xs,
          paddingHorizontal: spacing.lg,
          paddingVertical: spacing.sm,
          borderRadius: radius.dayChip,
          backgroundColor: mine ? colors.primary : colors.surface,
          borderWidth: 2,
          borderColor: highlighted ? colors.accent : 'transparent',
        }}
      >
        {quote ? (
          <Pressable
            onPress={onShowOriginal}
            onLongPress={onMenu}
            disabled={!onShowOriginal}
            style={{
              borderStartWidth: 3,
              borderStartColor: color,
              paddingStart: spacing.sm,
              paddingVertical: spacing.xs,
            }}
          >
            <Text numberOfLines={1} style={[typography.tiny, { color }]}>
              {quoteName}
            </Text>
            <Text numberOfLines={2} style={[typography.small, { color }]}>
              {quote.text}
            </Text>
          </Pressable>
        ) : null}
        <Text
          style={[
            typography.body,
            { color, writingDirection: rtl ? 'rtl' : 'ltr', textAlign: rtl ? 'right' : 'left' },
          ]}
        >
          {message.text}
        </Text>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            alignSelf: 'flex-end',
            gap: spacing.xs,
          }}
        >
          <Text style={[typography.tiny, { color: mine ? colors.onPrimary : colors.textMuted }]}>
            {messageTime(message.createdAt, now)}
          </Text>
          {mine ? (
            <View testID={read ? 'ticks-read' : 'ticks-sent'} style={{ flexDirection: 'row' }}>
              <Feather name="check" size={14} color={colors.onPrimary} />
              {read ? (
                // Overlaps the first one: the two read as a double tick.
                <Feather
                  name="check"
                  size={14}
                  color={colors.onPrimary}
                  style={{ marginStart: -8 }}
                />
              ) : null}
            </View>
          ) : null}
        </View>
      </Pressable>
    </View>
  );

  if (!onReply) return bubble;

  return (
    <ReanimatedSwipeable
      ref={swipe}
      friction={2}
      leftThreshold={48}
      overshootLeft={false}
      renderLeftActions={() => (
        <View style={{ justifyContent: 'center', paddingEnd: spacing.md }}>
          <Feather name="corner-up-left" size={22} color={colors.textMuted} />
        </View>
      )}
      onSwipeableWillOpen={() => {
        swipe.current?.close();
        onReply();
      }}
    >
      {bubble}
    </ReanimatedSwipeable>
  );
}
