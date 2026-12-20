// The conversations inbox (docs/api-contract.md, "Conversations"): types and pure helpers, tested in
// __tests__/conversations.test.ts.

import i18n, { type AppLanguage } from '@/i18n';
import { currentLanguage, formatDate, LOCALES } from '@/lib/format';

export type Conversation = {
  bookingId: string;
  name: string;
  serviceTitle: string | null;
  trade: { nameFr: string; nameAr: string; nameEn: string } | null;
  lastMessage: { text: string; mine: boolean; createdAt: string };
  unreadCount: number;
};
export type ConversationsAnswer = { items: Conversation[] };

export const CONVERSATIONS_PATH = '/api/messages/conversations';

// How often the open inbox asks again.
export const CONVERSATIONS_POLL_MS = 10_000;

// Lower case and without accents, so "helene" finds "Hélène".
const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

// The conversations whose name contains what was typed, in the same order.
export function searchConversations(items: readonly Conversation[], query: string): Conversation[] {
  const wanted = plain(query);
  return items.filter((item) => plain(item.name).includes(wanted));
}

// The booked service, else the trade in the language of the app, else nothing.
export function serviceLine(item: Conversation, language: AppLanguage = currentLanguage()): string {
  const names = { fr: 'nameFr', ar: 'nameAr', en: 'nameEn' } as const;
  return item.serviceTitle ?? item.trade?.[names[language]] ?? '';
}

// The last message on one line, with "Vous :" before mine.
export function previewLine(item: Conversation, language: AppLanguage = currentLanguage()): string {
  const text = item.lastMessage.text.replace(/\s+/g, ' ').trim();
  return item.lastMessage.mine ? i18n.getFixedT(language)('messages.you', { text }) : text;
}

const two = (value: number) => String(value).padStart(2, '0');
const startOfDay = (date: Date) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

// "14:32" today, "Hier", "lun." during the last week, then "2 déc." (with the year when it is not
// this one). Days are calendar days of the phone.
export function inboxTime(
  iso: string,
  language: AppLanguage = currentLanguage(),
  now: Date = new Date(),
): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const days = Math.round((startOfDay(now) - startOfDay(date)) / (24 * 60 * 60 * 1000));
  if (days <= 0) return `${two(date.getHours())}:${two(date.getMinutes())}`;
  if (days === 1) return i18n.getFixedT(language)('messages.yesterday');
  if (days < 7) {
    return new Intl.DateTimeFormat(LOCALES[language], { weekday: 'short' }).format(date);
  }
  return formatDate(date, language, { year: date.getFullYear() !== now.getFullYear() });
}

// What a screen reader reads for a row: "3 messages non lus de Sami Trabelsi, ...".
export function rowLabel(
  item: Conversation,
  language: AppLanguage = currentLanguage(),
  now: Date = new Date(),
): string {
  const who =
    item.unreadCount > 0
      ? i18n.getFixedT(language)('messages.unreadFrom', {
          count: item.unreadCount,
          name: item.name,
        })
      : item.name;
  return [
    who,
    serviceLine(item, language),
    previewLine(item, language),
    inboxTime(item.lastMessage.createdAt, language, now),
  ]
    .filter(Boolean)
    .join(', ');
}
