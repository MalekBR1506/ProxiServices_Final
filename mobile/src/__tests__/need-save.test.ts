import { assistantMessage, userMessage, type ChatAnswer, type ChatMessage } from '@/lib/chatbot';
import { NEED_TEXT_MAX, needArea, needBody, offersSaveNeed } from '@/lib/need-save';

function answer(overrides: Partial<ChatAnswer> = {}): ChatAnswer {
  return {
    conversationId: 'c1',
    reply: 'Je ne trouve pas ce métier pour le moment.',
    category: null,
    urgency: 'normal',
    action: 'offer_save_need',
    language: 'fr',
    quickReplies: [],
    summary: null,
    providers: [],
    need: 'jardinier',
    ...overrides,
  };
}

const offer = (): ChatMessage =>
  assistantMessage('m2', answer(), 'Je cherche un jardinier à Ariana');

describe('offersSaveNeed', () => {
  it('is true for an assistant answer with offer_save_need and a need', () => {
    expect(offersSaveNeed(offer())).toBe(true);
  });
  it('is false for another action', () => {
    expect(offersSaveNeed(assistantMessage('m2', answer({ action: 'answer' }), 'x'))).toBe(false);
  });
  it('is false without a need', () => {
    expect(offersSaveNeed(assistantMessage('m2', answer({ need: null }), 'x'))).toBe(false);
    expect(offersSaveNeed(assistantMessage('m2', answer({ need: '  ' }), 'x'))).toBe(false);
  });
  it('is false for a user bubble', () => {
    expect(offersSaveNeed(userMessage('m1', 'bonjour'))).toBe(false);
  });
});

describe('needBody', () => {
  it('sends the text of the user and the keyword of the assistant', () => {
    expect(needBody(offer())).toEqual({
      text: 'Je cherche un jardinier à Ariana',
      keyword: 'jardinier',
    });
  });
  it('falls back to the keyword when the user text is unknown', () => {
    expect(needBody(assistantMessage('m2', answer()))).toEqual({
      text: 'jardinier',
      keyword: 'jardinier',
    });
  });
  it('cuts the text to what the server accepts', () => {
    const long = assistantMessage('m2', answer(), 'a'.repeat(500));
    expect(needBody(long)?.text).toHaveLength(NEED_TEXT_MAX);
  });
  it('is null when nothing is offered', () => {
    expect(needBody(userMessage('m1', 'bonjour'))).toBeNull();
  });
});

describe('needArea (the states of the button)', () => {
  it('shows an enabled button at first', () => {
    expect(needArea(undefined)).toEqual({
      showButton: true,
      buttonDisabled: false,
      buttonLoading: false,
      showConfirmation: false,
      showError: false,
    });
    expect(needArea('idle').showButton).toBe(true);
  });
  it('disables the button and shows a spinner while sending', () => {
    expect(needArea('sending')).toMatchObject({
      showButton: true,
      buttonDisabled: true,
      buttonLoading: true,
      showConfirmation: false,
    });
  });
  it('replaces the button by the confirmation once saved', () => {
    expect(needArea('saved')).toMatchObject({ showButton: false, showConfirmation: true });
  });
  it('shows the error with the button again after a failure', () => {
    expect(needArea('error')).toMatchObject({
      showButton: true,
      buttonDisabled: false,
      showError: true,
      showConfirmation: false,
    });
  });
});
