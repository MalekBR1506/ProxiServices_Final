import { api } from '@/lib/api';

// The chat with the assistant (M10): the types of POST /api/chat (docs/api-contract.md, "Chat") and the
// small rules of the screen that do not need React, so they are tested alone (__tests__/chat.test.ts).

// A provider suggested by the assistant (shown as a card under its message).
export type ChatProvider = {
  id: string;
  name: string;
  rating: number;
  reviewCount: number;
  distanceKm: number | null;
  priceMin: number | null;
};

// The answer of the server, as it is in the contract. `summary` can be null (decided in M10): the
// code never needs it to be there.
export type ChatAnswer = {
  conversationId: string;
  // The id of the saved answer (the assistant message): the app sends it to flag the answer.
  messageId?: string;
  reply: string;
  category: string | null;
  urgency: 'low' | 'normal' | 'urgent';
  action: 'ask_more' | 'suggest_providers' | 'open_booking' | 'offer_save_need' | 'answer';
  language: 'fr' | 'ar' | 'derja' | 'en';
  quickReplies: string[];
  summary: string | null;
  providers: ChatProvider[];
  // The client's own words for what they look for, only with `offer_save_need` (else null).
  need?: string | null;
  // The provider to book, only with `open_booking` (else null).
  providerId?: string | null;
};

// One bubble of the list. The assistant bubble keeps its whole answer for the next steps
// (suggestions, chips, booking).
export type ChatMessage = {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  answer?: ChatAnswer;
  // For an assistant bubble: the text of the user message it answers (what "Enregistrer ma demande" saves).
  asked?: string;
};

// The assistant can take up to ~16 s when Gemini is slow and Groq answers instead (8 s per provider on the
// server, and one more try when the answer is in the wrong script), so the chat waits longer than the
// 15 s of the other calls.
export const CHAT_TIMEOUT_MS = 25_000;

// The server refuses a message longer than this (after the spaces around it are removed).
export const MAX_MESSAGE_LENGTH = 1000;

// The text to send, or null when there is nothing to send (empty or only spaces).
export function cleanMessage(text: string): string | null {
  const clean = text.trim();
  return clean.length === 0 ? null : clean.slice(0, MAX_MESSAGE_LENGTH);
}

// The conversation is started by the first answer, then the app sends its id with every next message.
export function sendChatMessage(
  message: string,
  conversationId: string | null,
  signal?: AbortSignal,
): Promise<ChatAnswer> {
  return api.post<ChatAnswer>(
    '/api/chat',
    conversationId === null ? { message } : { message, conversationId },
    { signal, timeoutMs: CHAT_TIMEOUT_MS },
  );
}

export function userMessage(id: string, text: string): ChatMessage {
  return { id, role: 'user', text };
}

export function assistantMessage(id: string, answer: ChatAnswer, asked?: string): ChatMessage {
  return { id, role: 'assistant', text: answer.reply, answer, asked };
}

// The conversation id to keep after a failed call: a conversation the server does not know any more
// (404) is forgotten, so the retry starts a new one instead of failing again.
export function conversationAfterError(code: string, current: string | null): string | null {
  return code === 'NOT_FOUND' ? null : current;
}

// true when the text is mostly written in Arabic letters (standard Arabic or derja in Arabic script), so
// its bubble and its chips are read from right to left. Latin text, digits and empty text are not.
export function isRtlText(text: string): boolean {
  const arabic = (text.match(/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/g) ?? []).length;
  const latin = (text.match(/[A-Za-z\u00C0-\u024F]/g) ?? []).length;
  return arabic > latin;
}

// The quick replies to show under the list: only those of the LAST bubble, only when it is an answer of
// the assistant, and not while a message is on its way or has failed (the user has moved on).
export function quickRepliesToShow(
  messages: readonly ChatMessage[],
  sending: boolean,
  errorCode: string | null,
): string[] {
  if (sending || errorCode !== null) return [];
  const last = messages[messages.length - 1];
  if (last?.role !== 'assistant') return [];
  return last.answer?.quickReplies ?? [];
}

// The list follows the conversation only while the reader is at the bottom. "Near" is this many points
// from the end: a long bubble, a card or a chip row under the thumb is still "at the bottom".
export const NEAR_BOTTOM_PX = 120;

// The part of a scroll event that tells where the reader is.
export type ScrollPosition = {
  contentOffset: { y: number };
  contentSize: { height: number };
  layoutMeasurement: { height: number };
};

// How far the large title of the screen has collapsed into the top bar, from 0 (the reader is at the top)
// to 1 (the large title has scrolled away): `distance` is the height of the large title block. It runs on
// the UI thread in the scroll handler, hence the directive. With reduce motion there is no in-between: the
// bar switches at half of the distance.
export function collapseProgress(offsetY: number, distance: number, reduceMotion: boolean): number {
  'worklet';
  if (distance <= 0) return 0;
  const raw = Math.min(Math.max(offsetY / distance, 0), 1);
  if (reduceMotion) return raw >= 0.5 ? 1 : 0;
  return raw;
}

// true when the end of the list is within `threshold` points of the bottom of the screen. A list shorter
// than the screen is always "at the bottom".
export function isNearBottom(
  position: ScrollPosition,
  threshold: number = NEAR_BOTTOM_PX,
): boolean {
  const { contentOffset, contentSize, layoutMeasurement } = position;
  return contentSize.height - (contentOffset.y + layoutMeasurement.height) <= threshold;
}
