import { authJson } from '@/lib/auth/responses';

import type { SuggestedProvider } from './suggestions';
import type { ChatReply } from './types';
import type { WhenChips } from './when';

// 404: the conversation does not exist, or it belongs to somebody else. The same answer for both, so
// nobody can find out which conversation ids exist.
export function conversationNotFound(): Response {
  return authJson({ error: { code: 'NOT_FOUND', message: 'Conversation not found.' } }, 404);
}

// The answer of POST /api/chat: the fields of the reply that the app needs, and the id of the
// conversation. `safety` is not in it (it is for the server and the admin). `quickReplies` is always a
// list, and only a question (ask_more) has some; `summary` is always there, and only
// suggest_providers and open_booking have one: whatever else a model sent is dropped. `providers` is
// always a list, and only suggest_providers has some (the top 3 of the search). `need` is always there,
// and only offer_save_need has one: the client's own words, for POST /api/needs. `messageId` is the id of
// the saved answer (the app sends it to POST /api/chat/flags to flag the answer). `providerId` is always
// there, and only open_booking has one: the best provider of the category (the first of the search), which
// the app opens the booking screen for, with the category and the summary. It never has one without a
// provider: when the search finds nobody the route turns open_booking into a plain answer.
export function chatAnswer(
  conversationId: string,
  answer: ChatReply,
  providers: readonly SuggestedProvider[] = [],
  messageId: string | null = null,
  whenChips: WhenChips | null = null,
): Response {
  const { reply, category, urgency, action, language } = answer;
  const asksMore = action === 'ask_more';
  const hasProblem = action === 'suggest_providers' || action === 'open_booking';
  return authJson(
    {
      conversationId,
      messageId,
      reply,
      category,
      urgency,
      action,
      language,
      quickReplies: asksMore ? (answer.quickReplies ?? []) : [],
      summary: hasProblem ? (answer.summary ?? null) : null,
      providers: action === 'suggest_providers' ? providers : [],
      need: action === 'offer_save_need' ? (answer.need ?? null) : null,
      // "Waktech ?": the question and the 4 chips (now, today, tomorrow, flexible), only with a list of providers.
      whenChips: action === 'suggest_providers' ? whenChips : null,
      providerId: action === 'open_booking' ? (providers[0]?.id ?? null) : null,
    },
    200,
  );
}
