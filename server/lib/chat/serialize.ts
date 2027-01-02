import type { BookingStatus } from '@/app/generated/prisma/client';

// The message object of docs/api-contract.md, "Booking messages".

export const messageSelect = {
  id: true,
  senderId: true,
  text: true,
  audioUrl: true,
  audioMs: true,
  createdAt: true,
  readAt: true,
} as const;

type MessageRow = {
  id: string;
  senderId: string;
  text: string;
  audioUrl: string | null;
  audioMs: number | null;
  createdAt: Date;
  readAt: Date | null;
};

export type MessageObject = {
  id: string;
  senderId: string;
  text: string;
  // A voice message has an empty text, the URL of its sound and its length (null for a text message).
  audioUrl: string | null;
  audioMs: number | null;
  createdAt: string;
  readAt: string | null;
};

export function serializeMessage(row: MessageRow): MessageObject {
  return {
    id: row.id,
    senderId: row.senderId,
    text: row.text,
    audioUrl: row.audioUrl,
    audioMs: row.audioMs,
    createdAt: row.createdAt.toISOString(),
    readAt: row.readAt ? row.readAt.toISOString() : null,
  };
}

// New messages can be written only while the booking is accepted or in progress. Before that the chat
// is not open yet; after it (declined, cancelled, completed) it can only be read.
export function canSendMessages(status: BookingStatus): boolean {
  return status === 'ACCEPTED' || status === 'IN_PROGRESS';
}
