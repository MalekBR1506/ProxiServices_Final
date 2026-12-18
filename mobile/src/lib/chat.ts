// The chat of a booking (docs/api-contract.md, "Booking messages"): types of the answers and the pure
// helpers of the screen. No React here, so everything is tested in __tests__/chat.test.ts. The texts
// are French for now: they move to i18n when it is added.

export type ChatMessage = {
  id: string;
  // The id of the user account of the sender.
  senderId: string;
  text: string;
  // ISO date.
  createdAt: string;
  readAt: string | null;
};

export type MessagesAnswer = { items: ChatMessage[]; canSend: boolean };

export type BookingStatus =
  'PENDING' | 'ACCEPTED' | 'DECLINED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';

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

export function messagesPath(bookingId: string): string {
  return `${bookingPath(bookingId)}/messages`;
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

// The banner that replaces the input when nothing can be sent.
export function readOnlyText(status: BookingStatus): string {
  switch (status) {
    case 'PENDING':
      return 'La discussion ouvrira quand la demande sera acceptée.';
    case 'DECLINED':
      return 'Demande refusée. La discussion est en lecture seule.';
    case 'CANCELLED':
      return 'Réservation annulée. La discussion est en lecture seule.';
    case 'COMPLETED':
      return 'Intervention terminée. La discussion est en lecture seule.';
    default:
      return 'La discussion est en lecture seule.';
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

// Adds messages after the ones already shown, without a duplicate.
export function appendMessages(
  shown: readonly ChatMessage[],
  next: readonly ChatMessage[],
): ChatMessage[] {
  const seen = new Set(shown.map((item) => item.id));
  return [...shown, ...next.filter((item) => !seen.has(item.id))];
}

// What a screen reader reads for a bubble.
export function bubbleAccessibilityLabel(
  message: ChatMessage,
  mine: boolean,
  partner: string,
  now: Date = new Date(),
): string {
  return `${mine ? 'Vous' : partner}, ${messageTime(message.createdAt, now)} : ${message.text}`;
}

// ---------- Opening the chat ----------

export const MESSAGE_LABEL = 'Message';

export function messageAccessibilityLabel(name: string, unread = 0): string {
  const label = `Envoyer un message à ${name}`;
  if (unread < 1) return label;
  return `${label}, ${unread} ${unread === 1 ? 'message non lu' : 'messages non lus'}`;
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
