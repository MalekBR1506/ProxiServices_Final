import { useEffect, useRef, useState } from 'react';
import { FlatList, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { seenAt, type ChatMessage, type LastSeen } from '@/lib/chat';
import { chatRows, readIds } from '@/lib/chat-timeline';
import { useTheme } from '@/lib/theme';

import { MessageBubble } from './MessageBubble';

const HIGHLIGHT_MS = 1_500;

// The messages of a chat, newest at the bottom, with a separator per day. Tapping the quote of an
// answer scrolls to the original and highlights it.
export function MessageList({
  messages,
  userId,
  partner,
  lastSeen,
  onReply,
  onMenu,
  onCopy,
  onDelete,
}: Readonly<{
  messages: readonly ChatMessage[];
  userId: string;
  partner: string;
  lastSeen: LastSeen | null;
  // Undefined when nothing can be written.
  onReply?: (message: ChatMessage) => void;
  onMenu: (message: ChatMessage) => void;
  onCopy: (message: ChatMessage) => void;
  // Opens the confirmation.
  onDelete: (message: ChatMessage) => void;
}>) {
  // Renders the separators again when the language changes.
  useTranslation();
  const { colors, typography, spacing, radius } = useTheme();
  const list = useRef<FlatList>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [highlighted, setHighlighted] = useState<string | null>(null);
  // The reference of the times and of the separators: one value per render.
  const now = new Date();

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  // Inverted list: the data is newest first.
  const rows = chatRows(messages, undefined, now).reverse();
  const read = readIds(messages, userId, lastSeen);
  const lastSeenAt = seenAt(messages, userId, lastSeen);
  const lastId = messages.at(-1)?.id;
  const loaded = new Set(messages.map((item) => item.id));

  const showOriginal = (id: string) => {
    const index = rows.findIndex((row) => row.key === id);
    if (index < 0) return;
    list.current?.scrollToIndex({ index, viewPosition: 0.5 });
    setHighlighted(id);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setHighlighted(null), HIGHLIGHT_MS);
  };

  return (
    <FlatList
      ref={list}
      inverted
      data={rows}
      keyExtractor={(row) => row.key}
      // A row that is not measured yet: scroll close to it, then to it.
      onScrollToIndexFailed={({ index, averageItemLength }) => {
        list.current?.scrollToOffset({ offset: index * averageItemLength });
        setTimeout(() => list.current?.scrollToIndex({ index, viewPosition: 0.5 }), 100);
      }}
      renderItem={({ item: row }) => {
        if (row.kind === 'day') {
          return (
            <View style={{ alignItems: 'center', paddingVertical: spacing.sm }}>
              <Text
                accessibilityRole="header"
                style={[
                  typography.tiny,
                  {
                    color: colors.text,
                    backgroundColor: colors.surfaceAlt,
                    borderRadius: radius.full,
                    overflow: 'hidden',
                    paddingHorizontal: spacing.md,
                    paddingVertical: spacing.xs,
                  },
                ]}
              >
                {row.label}
              </Text>
            </View>
          );
        }
        const { message } = row;
        const quoted = message.replyTo;
        const mine = message.senderId === userId;
        return (
          <View style={{ marginTop: row.grouped ? spacing.xs : spacing.md }}>
            <MessageBubble
              message={message}
              mine={mine}
              partner={partner}
              userId={userId}
              now={now}
              read={read.has(message.id)}
              seenAt={message.id === lastId ? lastSeenAt : null}
              highlighted={highlighted === message.id}
              onReply={onReply ? () => onReply(message) : undefined}
              onMenu={() => onMenu(message)}
              onCopy={() => onCopy(message)}
              onDelete={() => onDelete(message)}
              onShowOriginal={
                quoted && loaded.has(quoted.id) ? () => showOriginal(quoted.id) : undefined
              }
            />
          </View>
        );
      }}
      keyboardShouldPersistTaps="handled"
      style={{ flex: 1 }}
      contentContainerStyle={{ padding: spacing.page }}
    />
  );
}
