// The conversations inbox (docs/api-contract.md, "Conversations"): types and pure helpers, tested in
// __tests__/conversations.test.ts.

export type Conversation = { bookingId: string; name: string; lastMessageAt: string };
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
