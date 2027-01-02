import { api } from '@/lib/api';
import type { ChatMessage } from '@/lib/chatbot';

// "Enregistrer ma demande" (M31): when the assistant finds no trade for a request, its answer has the
// action `offer_save_need` and the client's own words in `need`. The button under the bubble sends them
// to POST /api/needs (docs/api-contract.md, "Unmet needs"). Pure rules here, tested alone
// (__tests__/need-save.test.ts).

// The server refuses a text longer than this.
export const NEED_TEXT_MAX = 200;

export type SaveNeedState = 'idle' | 'sending' | 'saved' | 'error';

export type SaveNeedBody = { text: string; keyword: string };

// true for an assistant bubble that offers to save the need.
export function offersSaveNeed(message: ChatMessage): boolean {
  if (message.role !== 'assistant') return false;
  const answer = message.answer;
  return (
    answer?.action === 'offer_save_need' &&
    typeof answer.need === 'string' &&
    answer.need.trim().length > 0
  );
}

// The body of POST /api/needs: the text of the user's message that led to the answer (as written) and
// the word the assistant found. null when there is nothing to save.
export function needBody(message: ChatMessage): SaveNeedBody | null {
  if (!offersSaveNeed(message)) return null;
  const keyword = (message.answer?.need ?? '').trim();
  const text = (message.asked ?? '').trim() || keyword;
  return { text: text.slice(0, NEED_TEXT_MAX), keyword };
}

// What the area under the bubble shows for a state: the button (idle, error: pressable; sending: disabled
// with a spinner), the confirmation (saved: the button is gone and does not come back) and the error.
export type NeedArea = {
  showButton: boolean;
  buttonDisabled: boolean;
  buttonLoading: boolean;
  showConfirmation: boolean;
  showError: boolean;
};

export function needArea(state: SaveNeedState | undefined): NeedArea {
  const current = state ?? 'idle';
  return {
    showButton: current !== 'saved',
    buttonDisabled: current === 'sending',
    buttonLoading: current === 'sending',
    showConfirmation: current === 'saved',
    showError: current === 'error',
  };
}

export function saveNeed(body: SaveNeedBody): Promise<unknown> {
  return api.post('/api/needs', body);
}
