// The chat of a booking (docs/api-contract.md, "Booking messages"): types of the answers and the pure
// helpers of the screen. No React here, so everything is tested in __tests__/chat.test.ts. The quick
// replies are in the dictionaries; the other texts are French for now.

import i18n from '@/i18n';

import { formatDuration } from './voice';

export type ChatMessage = {
  id: string;
  // The id of the user account of the sender.
  senderId: string;
  // Empty for a voice message.
  text: string;
  // A voice message: the URL of its sound and its length in milliseconds. null for a text message.
  audioUrl: string | null;
  audioMs: number | null;
  // ISO date.
  createdAt: string;
  readAt: string | null;
};

export type MessagesAnswer = { items: ChatMessage[]; canSend: boolean };

export type BookingStatus =
  'PENDING' | 'ACCEPTED' | 'DECLINED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED' | 'EXPIRED';

// Only what the chat needs from GET /api/bookings/{id}.
export type ChatBooking = {
  id: string;
  status: BookingStatus;
  client: { name: string };
  provider: { name: string };
};

export const MESSAGE_MAX = 2000;

export function bookingPath(bookingId: string): string {
  return `/api/bookings/${encodeURIComponent(bookingId)}`;
}

// `after` (the id of a message) asks only for the newer ones.
export function messagesPath(bookingId: string, after?: string): string {
  const path = `${bookingPath(bookingId)}/messages`;
  return after ? `${path}?after=${encodeURIComponent(after)}` : path;
}

// The other person of the conversation, shown in the header.
export function partnerName(booking: ChatBooking, role: string): string {
  return role === 'PROVIDER' ? booking.client.name : booking.provider.name;
}

// The text that would be sent (trimmed), or null when there is nothing to send.
export function messageToSend(draft: string): string | null {
  const text = draft.trim();
  return text.length > 0 && text.length <= MESSAGE_MAX ? text : null;
}

// Ready-made messages, one tap each, shown above the input while the chat is open. They are written
// in the language of the sender (the dictionary key 'quickReplies'), like a typed message.
export function quickReplies(role: string): readonly string[] {
  if (role === 'PROVIDER') {
    return [
      i18n.t('quickReplies.arriving'),
      i18n.t('quickReplies.atDoor'),
      i18n.t('quickReplies.late'),
      i18n.t('quickReplies.done'),
    ];
  }
  if (role === 'CLIENT') {
    return [i18n.t('quickReplies.here'), i18n.t('quickReplies.ring'), i18n.t('quickReplies.where')];
  }
  return [];
}

// "C'est terminé" tells the client that the job is over: it asks for a confirmation before it is sent.
export function needsConfirmation(text: string): boolean {
  return text === i18n.t('quickReplies.done');
}

// The banner that replaces the input when nothing can be sent.
export function readOnlyText(status: BookingStatus): string {
  switch (status) {
    case 'PENDING':
      return i18n.t('chatScreen.readOnlyPending');
    case 'DECLINED':
      return i18n.t('chatScreen.readOnlyDeclined');
    case 'CANCELLED':
      return i18n.t('chatScreen.readOnlyCancelled');
    case 'COMPLETED':
      return i18n.t('chatScreen.readOnlyCompleted');
    default:
      return i18n.t('chatScreen.readOnly');
  }
}

const ARABIC = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
// The first letter that has a direction: Arabic or Latin (digits, spaces and emoji have none).
const FIRST_LETTER = new RegExp(`${ARABIC.source}|[A-Za-z\\u00C0-\\u024F]`);

// A message is written right to left when its first letter is Arabic.
export function isRtlText(text: string): boolean {
  const first = FIRST_LETTER.exec(text);
  return first !== null && ARABIC.test(first[0]);
}

const MONTHS = [
  'janv.',
  'févr.',
  'mars',
  'avr.',
  'mai',
  'juin',
  'juil.',
  'août',
  'sept.',
  'oct.',
  'nov.',
  'déc.',
];

const two = (value: number) => String(value).padStart(2, '0');

// "09:30" today, "4 déc. 09:30" another day, with the year when it is not this year.
export function messageTime(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const time = `${two(date.getHours())}:${two(date.getMinutes())}`;
  if (date.toDateString() === now.toDateString()) return time;
  const year = date.getFullYear() === now.getFullYear() ? '' : ` ${date.getFullYear()}`;
  return `${date.getDate()} ${MONTHS[date.getMonth()]}${year} ${time}`;
}

// Adds messages to the ones already shown, without a duplicate, oldest first as the server orders
// them: a message of the other person can arrive after mine although it was written before it.
export function appendMessages(
  shown: readonly ChatMessage[],
  next: readonly ChatMessage[],
): ChatMessage[] {
  const seen = new Set(shown.map((item) => item.id));
  return [...shown, ...next.filter((item) => !seen.has(item.id))].sort(
    (a, b) => compare(a.createdAt, b.createdAt) || compare(a.id, b.id),
  );
}

const compare = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

// True when one of these messages was written by the other person and is not read yet.
export function hasUnreadFrom(messages: readonly ChatMessage[], userId: string): boolean {
  return messages.some((item) => item.senderId !== userId && item.readAt === null);
}

// ---------- The automatic refresh ----------

// How often the open chat asks for new messages.
export const CHAT_POLL_MS = 5_000;
// A request that gets no answer is cancelled, so the next one can run.
export const CHAT_POLL_TIMEOUT_MS = 20_000;

// Runs `check` at once, then every `intervalMs`, never two at the same time. stop() ends the timer and
// cancels the request that is running (through the signal). A failed check is tried again next time.
export function createPoller(
  check: (signal: AbortSignal) => Promise<void>,
  intervalMs: number = CHAT_POLL_MS,
): { start: () => void; stop: () => void } {
  let timer: ReturnType<typeof setInterval> | null = null;
  let running: AbortController | null = null;

  const tick = async () => {
    if (running) return;
    const controller = new AbortController();
    running = controller;
    const timeout = setTimeout(() => controller.abort(), CHAT_POLL_TIMEOUT_MS);
    try {
      await check(controller.signal);
    } catch {
      // The messages shown stay.
    } finally {
      clearTimeout(timeout);
      if (running === controller) running = null;
    }
  };

  const stop = () => {
    if (timer !== null) clearInterval(timer);
    timer = null;
    running?.abort();
    running = null;
  };
  const start = () => {
    stop();
    void tick();
    timer = setInterval(() => void tick(), intervalMs);
  };

  return { start, stop };
}

export function isVoiceMessage(message: Pick<ChatMessage, 'audioUrl'>): boolean {
  return message.audioUrl !== null;
}

// What a screen reader reads for a bubble. `voiceName` is the words "Message vocal" in the language of
// the app: a voice message reads "<name>, 0:12".
export function bubbleAccessibilityLabel(
  message: ChatMessage,
  mine: boolean,
  partner: string,
  now: Date = new Date(),
  voiceName = i18n.t('voice.message'),
): string {
  const content = isVoiceMessage(message)
    ? `${voiceName}, ${formatDuration(message.audioMs ?? 0)}`
    : message.text;
  return `${mine ? i18n.t('chatScreen.you') : partner}, ${messageTime(message.createdAt, now)} : ${content}`;
}

// ---------- Opening the chat ----------

// The label of the button that opens the chat.
export const messageLabel = (): string => i18n.t('chatScreen.open');

export function messageAccessibilityLabel(name: string, unread = 0): string {
  const label = i18n.t('chatScreen.sendTo', { name });
  if (unread < 1) return label;
  return `${label}, ${i18n.t('chatScreen.unread', { count: unread })}`;
}

export const UNREAD_MESSAGES_PATH = '/api/messages/unread';

// POST: marks the messages of the other person as read.
export function readMessagesPath(bookingId: string): string {
  return `${messagesPath(bookingId)}/read`;
}

// A booking has a chat once it was accepted: while it is accepted or in progress (both can write), and
// after it is completed, or cancelled after being accepted (read only, the history stays). A pending or
// declined request has none.
export function canOpenChat(booking: {
  status: BookingStatus;
  acceptedAt?: string | null;
}): boolean {
  switch (booking.status) {
    case 'ACCEPTED':
    case 'IN_PROGRESS':
    case 'COMPLETED':
      return true;
    case 'CANCELLED':
      return Boolean(booking.acceptedAt);
    default:
      return false;
  }
}
