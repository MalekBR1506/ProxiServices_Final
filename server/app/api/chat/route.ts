import { validationError } from '@/lib/api-error';
import { requireUser } from '@/lib/auth';
import { readJsonObject } from '@/lib/auth/request';
import { withNoStore } from '@/lib/admin/responses';
import {
  addMessage,
  flagMessage,
  loadHistory,
  ownsConversation,
  startConversation,
} from '@/lib/chatbot/conversations';
import { askAssistant } from '@/lib/chatbot/assistant';
import { noProviderReply } from '@/lib/chatbot/no-providers';
import { placeLine, placeVariant, searchPosition } from '@/lib/chatbot/place';
import { maskPersonalData } from '@/lib/chatbot/privacy';
import { buildContents, type ChatHistoryMessage } from '@/lib/chatbot/prompt';
import { chatAnswer, conversationNotFound } from '@/lib/chatbot/responses';
import { suggestProviders } from '@/lib/chatbot/suggestions';
import { rateLimit, rateLimited } from '@/lib/rate-limit';
import { chatRequestSchema } from '@/lib/validation/chat';

// 20 messages per 10 minutes for each user (docs/chatbot.md, "Privacy and limits").
const CHAT_RATE_LIMIT = { limit: 20, windowMs: 10 * 60 * 1000 };

// The chatbot: a message of a logged in user, answered by the model. Body { message, conversationId?,
// lat?, lng? }. Without conversationId a new conversation starts; with one, the message continues it
// (the model reads the last messages of it). Answers 200 { conversationId, reply, category, urgency,
// action, language, quickReplies, summary, providers, need, providerId, messageId }, 400, 401, 404 or 429 (more than 20 messages in 10 minutes). See docs/api-contract.md, "Chat".
export async function POST(request: Request) {
  const auth = await requireUser(request);
  if (auth instanceof Response) return auth;

  const read = await readJsonObject(request);
  if (!read.ok) {
    return withNoStore(read.response);
  }
  const parsed = chatRequestSchema.safeParse(read.body);
  if (!parsed.success) {
    return withNoStore(validationError(parsed.error));
  }

  // The rate limit comes BEFORE anything is saved and before any model is called: a refused message
  // costs nothing. A message that is not valid (400) does not count.
  const limited = rateLimit(`chat:${auth.user.id}`, CHAT_RATE_LIMIT);
  if (!limited.allowed) return rateLimited(limited.retryAfter);

  const { message, conversationId: requestedId, lat, lng, governorate } = parsed.data;
  // The saved position of the client, or the capital of the governorate they chose to change the place.
  const position = searchPosition(
    lat !== undefined && lng !== undefined ? { lat, lng } : undefined,
    governorate,
  );

  // Phone numbers and e-mails are removed BEFORE the text is stored and before it goes to the model:
  // the original text is not kept anywhere.
  const text = maskPersonalData(message);

  // The conversation, and what the model has already read of it. The history is read BEFORE the new
  // message is saved, so the new message is not in it twice.
  let conversationId: string;
  let messageId: string;
  let history: ChatHistoryMessage[] = [];
  if (requestedId === undefined) {
    ({ conversationId, messageId } = await startConversation(auth.user.id, text));
  } else {
    if (!(await ownsConversation(auth.user.id, requestedId))) return conversationNotFound();
    conversationId = requestedId;
    history = await loadHistory(conversationId);
    messageId = await addMessage(conversationId, 'USER', text);
  }

  // The message of the client is saved before anybody answers, so it is kept whatever happens next.
  // Gemini, then Groq, then the keyword fallback (lib/chatbot/assistant.ts, which also logs which one
  // answered or failed): there is always an answer, so this route never answers 503.
  // The keyword fallback also gets the previous message of the client, to keep the trade it named.
  const previousUserMessage = history.findLast(({ role }) => role === 'USER')?.content;
  const answer = await askAssistant(buildContents(history, text), text, previousUserMessage);
  const { safety } = answer;
  // The providers of the category, near the client when a position was sent. The position is only used
  // for this search: it is not stored and not sent to the model. A search that fails gives [].
  const wantsProviders =
    (answer.action === 'suggest_providers' || answer.action === 'open_booking') &&
    answer.category !== null;
  const providers =
    wantsProviders && answer.category !== null
      ? await suggestProviders(answer.category, position)
      : [];
  // (open_booking uses the same search: the best provider of the category is the one the booking opens
  // for, see `providerId` in responses.ts.) The model wrote "here are the providers" before the search
  // ran. When the search finds nobody, that reply would be false: a fixed text says so instead (lib/chatbot/no-providers.ts), the action becomes
  // a plain answer, and that is the reply that is stored too.
  const finalAnswer =
    wantsProviders && providers.length === 0
      ? {
          ...answer,
          action: 'answer' as const,
          reply: noProviderReply(answer.language, answer.reply),
          summary: null,
          quickReplies: [],
        }
      : answer;
  const answerId = await addMessage(conversationId, 'ASSISTANT', finalAnswer.reply);
  // A model judged the message of the client: anything but ok is flagged for the admin. The keyword
  // fallback judges nothing (its safety is always ok), so it never flags. The app does not get `safety`:
  // it is for the server and the admin, not for the screen of the client.
  if (safety !== 'ok') await flagMessage(messageId, safety);
  // "Fi Ben Arous, sa7 ?": the place of the search, said in one line with a chip to change it. Only
  // with a list of providers.
  const place =
    finalAnswer.action === 'suggest_providers' && providers.length > 0
      ? placeLine(position, placeVariant(finalAnswer.language, finalAnswer.reply))
      : null;
  return chatAnswer(conversationId, finalAnswer, providers, answerId, place);
}
