// What the open chat shows besides the texts: the date separators, the grouping by sender and the
// ticks. Pure, tested in __tests__/chat-timeline.test.ts.

import i18n, { type AppLanguage } from '@/i18n';
import type { ChatMessage, LastSeen } from '@/lib/chat';
import { currentLanguage, LOCALES } from '@/lib/format';

const startOfDay = (date: Date) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

// "Aujourd'hui", "Hier", then "lundi 15 décembre" (with the year when it is not this one).
export function dayLabel(
  iso: string,
  language: AppLanguage = currentLanguage(),
  now: Date = new Date(),
): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const days = Math.round((startOfDay(now) - startOfDay(date)) / (24 * 60 * 60 * 1000));
  const t = i18n.getFixedT(language);
  if (days === 0) return t('chat.today');
  if (days === 1) return t('chat.yesterday');
  return new Intl.DateTimeFormat(LOCALES[language], {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: date.getFullYear() === now.getFullYear() ? undefined : 'numeric',
  }).format(date);
}

export type ChatRow =
  | { kind: 'day'; key: string; label: string }
  // `grouped`: written by the same person as the message just above, the same day.
  | { kind: 'message'; key: string; message: ChatMessage; grouped: boolean };

// The messages (oldest first) with a separator before the first one of each day.
export function chatRows(
  messages: readonly ChatMessage[],
  language: AppLanguage = currentLanguage(),
  now: Date = new Date(),
): ChatRow[] {
  const rows: ChatRow[] = [];
  let previous: ChatMessage | null = null;
  for (const message of messages) {
    const newDay =
      !previous ||
      startOfDay(new Date(previous.createdAt)) !== startOfDay(new Date(message.createdAt));
    if (newDay) {
      rows.push({
        kind: 'day',
        key: `day-${message.id}`,
        label: dayLabel(message.createdAt, language, now),
      });
    }
    rows.push({
      kind: 'message',
      key: message.id,
      message,
      grouped: !newDay && previous?.senderId === message.senderId,
    });
    previous = message;
  }
  return rows;
}

// The ids of my messages that the other person has read. The automatic refresh only brings new
// messages, so `lastSeen` tells about the older ones: all of mine up to it are read.
export function readIds(
  messages: readonly ChatMessage[],
  userId: string,
  lastSeen: LastSeen | null,
): ReadonlySet<string> {
  const upTo = messages.findIndex((item) => item.id === lastSeen?.id);
  return new Set(
    messages
      .filter((item, index) => item.senderId === userId && (item.readAt !== null || index <= upTo))
      .map((item) => item.id),
  );
}
