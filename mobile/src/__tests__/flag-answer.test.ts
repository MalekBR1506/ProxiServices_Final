import { ApiError } from '@/lib/api';
import { assistantMessage, userMessage, type ChatAnswer } from '@/lib/chatbot';
import { FLAG_REASONS, canFlag, flagArea, flagBody, isAlreadyFlagged } from '@/lib/flag-answer';

function answer(overrides: Partial<ChatAnswer> = {}): ChatAnswer {
  return {
    conversationId: 'c1',
    messageId: 'msg1',
    reply: 'Un électricien arrive.',
    category: 'electricity',
    urgency: 'normal',
    action: 'answer',
    language: 'fr',
    quickReplies: [],
    summary: null,
    providers: [],
    ...overrides,
  };
}

describe('canFlag', () => {
  it('is true for an assistant answer only', () => {
    expect(canFlag(assistantMessage('m2', answer()))).toBe(true);
    expect(canFlag(userMessage('m1', 'bonjour'))).toBe(false);
  });
});

describe('flagBody', () => {
  it('sends the messageId and the reason', () => {
    expect(flagBody(assistantMessage('m2', answer()), 'WRONG_TRADE')).toEqual({
      messageId: 'msg1',
      reason: 'WRONG_TRADE',
    });
  });
  it('falls back to the text of the answer when there is no id (never both)', () => {
    const body = flagBody(assistantMessage('m2', answer({ messageId: undefined })), 'RUDE');
    expect(body).toEqual({ answer: 'Un électricien arrive.', reason: 'RUDE' });
    expect(body).not.toHaveProperty('messageId');
  });
  it('is null for the bubble of the user', () => {
    expect(flagBody(userMessage('m1', 'x'), 'OTHER')).toBeNull();
  });
  it('offers the four reasons of the server', () => {
    expect(FLAG_REASONS.map((reason) => reason.value)).toEqual([
      'WRONG_TRADE',
      'WRONG_LANGUAGE',
      'RUDE',
      'OTHER',
    ]);
  });
});

describe('flagArea (the states)', () => {
  it('idle: the menu can open, nothing shown', () => {
    expect(flagArea(undefined)).toEqual({
      showThanks: false,
      showError: false,
      canOpenMenu: true,
      reasonsDisabled: false,
    });
  });
  it('sending: the menu cannot open and the reasons are disabled', () => {
    expect(flagArea('sending')).toMatchObject({ canOpenMenu: false, reasonsDisabled: true });
  });
  it('flagged: the thanks, and no second flag', () => {
    expect(flagArea('flagged')).toMatchObject({ showThanks: true, canOpenMenu: false });
  });
  it('error: the error, and the menu opens again', () => {
    expect(flagArea('error')).toMatchObject({ showError: true, canOpenMenu: true });
  });
});

describe('isAlreadyFlagged', () => {
  it('knows the 409 of the server', () => {
    const conflict = new ApiError({ status: 409, code: 'ALREADY_FLAGGED', message: 'x' });
    expect(isAlreadyFlagged(conflict)).toBe(true);
    expect(
      isAlreadyFlagged(new ApiError({ status: 500, code: 'INTERNAL_ERROR', message: 'x' })),
    ).toBe(false);
    expect(isAlreadyFlagged(new Error('x'))).toBe(false);
  });
});
