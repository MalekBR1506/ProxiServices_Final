import type { BookingStatus } from '@/app/generated/prisma/client';

// The message object of docs/api-contract.md, "Booking messages".

export const messageSelect = {
  id: true,
  senderId: true,
  text: true,
  createdAt: true,
  readAt: true,
  replyTo: { select: { id: true, senderId: true, text: true } },
} as const;

// The most characters of the quoted message (the app shows it on two lines at most).
export const QUOTE_MAX = 120;

export type Quote = { id: string; senderId: string; text: string };

type MessageRow = {
  id: string;
  senderId: string;
  text: string;
  createdAt: Date;
  readAt: Date | null;
  replyTo?: Quote | null;
};

export type MessageObject = {
  id: string;
  senderId: string;
  text: string;
  createdAt: string;
  readAt: string | null;
  replyTo: Quote | null;
};

export function serializeMessage(row: MessageRow): MessageObject {
  return {
    id: row.id,
    senderId: row.senderId,
    text: row.text,
    createdAt: row.createdAt.toISOString(),
    readAt: row.readAt ? row.readAt.toISOString() : null,
    // Cut by character, so an emoji is never split in two.
    replyTo: row.replyTo
      ? { ...row.replyTo, text: Array.from(row.replyTo.text).slice(0, QUOTE_MAX).join('') }
      : null,
  };
}

// New messages can be written only while the booking is accepted or in progress. Before that the chat
// is not open yet; after it (declined, cancelled, completed) it can only be read.
export function canSendMessages(status: BookingStatus): boolean {
  return status === 'ACCEPTED' || status === 'IN_PROGRESS';
}
