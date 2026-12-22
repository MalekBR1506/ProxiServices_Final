import { normalizeText } from './categories';
import { clientWord, hasInsult } from './fallback';
import type { ChatReply } from './types';

// The model is never trusted (docs/chatbot.md, "Offer to save a need"): when it answers
// offer_save_need, the words it gives must be really in the message of the client (this one or the
// previous one), as whole words, and must hold no insult. Otherwise the server takes the word of the
// client itself (clientWord), and when there is none the offer is dropped (the caller then uses the
// keyword fallback, which asks for details).

function containsWords(text: string, words: string): boolean {
  const needle = normalizeText(words);
  if (needle === '') return false;
  return ` ${normalizeText(text)} `.includes(` ${needle} `);
}

// The words to save for this reply, or null when the offer can not be made.
export function checkedNeed(
  need: string | null | undefined,
  message: string,
  previousUserMessage?: string,
): string | null {
  const given = need?.trim();
  if (given && !hasInsult(given)) {
    const inMessage = containsWords(message, given);
    const inPrevious =
      previousUserMessage !== undefined && containsWords(previousUserMessage, given);
    if (inMessage || inPrevious) return given;
  }
  return clientWord(message);
}

// The reply with its need checked: an offer_save_need keeps its action only with words of the client. Any
// other action has no need. Returns null when the offer must be dropped.
export function withCheckedNeed(
  reply: ChatReply,
  message: string,
  previousUserMessage?: string,
): ChatReply | null {
  if (reply.action !== 'offer_save_need') return reply.need ? { ...reply, need: null } : reply;
  const need = checkedNeed(reply.need, message, previousUserMessage);
  if (need === null) return null;
  return { ...reply, category: null, need };
}
