import { api, ApiError } from '@/lib/api';
import type { ChatMessage } from '@/lib/chatbot';

// "Signaler cette réponse" (M20): a long press on a bubble of the assistant opens a small menu; the user
// picks why the answer is wrong, and the app sends it to POST /api/chat/flags (docs/api-contract.md,
// "Chat flags"). One flag per user and answer: the server answers 409 ALREADY_FLAGGED the second time.
// Pure rules here, tested alone (__tests__/flag-answer.test.ts).

export const FLAG_REASONS = [
  { value: 'WRONG_TRADE', labelKey: 'chat.flag.reasons.wrongTrade' },
  { value: 'WRONG_LANGUAGE', labelKey: 'chat.flag.reasons.wrongLanguage' },
  { value: 'RUDE', labelKey: 'chat.flag.reasons.rude' },
  { value: 'OTHER', labelKey: 'chat.flag.reasons.other' },
] as const;

export type FlagReasonValue = (typeof FLAG_REASONS)[number]['value'];

export type FlagAnswerState = 'idle' | 'sending' | 'flagged' | 'error';

export type FlagBody =
  { messageId: string; reason: FlagReasonValue } | { answer: string; reason: FlagReasonValue };

// Only an answer of the assistant can be flagged (not the user's own bubble).
export function canFlag(message: ChatMessage): boolean {
  return message.role === 'assistant' && message.answer !== undefined;
}

// The body of the call: the id of the answer when the server gave one, else its text (the contract
// accepts exactly one of the two). null when the bubble can not be flagged.
export function flagBody(message: ChatMessage, reason: FlagReasonValue): FlagBody | null {
  if (!canFlag(message)) return null;
  const messageId = message.answer?.messageId;
  if (typeof messageId === 'string' && messageId !== '') return { messageId, reason };
  return { answer: message.text.slice(0, 5000), reason };
}

// What the area under the bubble shows: nothing, the thanks, or the error. The menu stays openable
// after an error (to try again) and is closed to a second flag once flagged.
export type FlagArea = {
  showThanks: boolean;
  showError: boolean;
  canOpenMenu: boolean;
  reasonsDisabled: boolean;
};

export function flagArea(state: FlagAnswerState | undefined): FlagArea {
  const current = state ?? 'idle';
  return {
    showThanks: current === 'flagged',
    showError: current === 'error',
    canOpenMenu: current === 'idle' || current === 'error',
    reasonsDisabled: current === 'sending',
  };
}

// The server says "already flagged": for the user it is done.
export function isAlreadyFlagged(error: unknown): boolean {
  return error instanceof ApiError && error.code === 'ALREADY_FLAGGED';
}

export async function sendFlag(body: FlagBody): Promise<void> {
  try {
    await api.post('/api/chat/flags', body);
  } catch (error) {
    if (isAlreadyFlagged(error)) return;
    throw error;
  }
}

// Is the menu of reasons on screen? It opens on the long press and stays open while the flag is sent (the
// picked reason shows a spinner); once the answer is there, thanks or error, it closes by itself.
export function flagSheetOpen(
  menuOpen: boolean,
  picked: FlagReasonValue | null,
  state: FlagAnswerState | undefined,
): boolean {
  if (!menuOpen) return false;
  return !(picked !== null && (state === 'flagged' || state === 'error'));
}

// The reason whose button shows the spinner: only while the request is on its way.
export function pendingReason(
  picked: FlagReasonValue | null,
  state: FlagAnswerState | undefined,
): FlagReasonValue | null {
  return state === 'sending' ? picked : null;
}
