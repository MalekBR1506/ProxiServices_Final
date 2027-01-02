import { api } from '@/lib/api';
import {
  CHAT_TIMEOUT_MS,
  MAX_MESSAGE_LENGTH,
  assistantMessage,
  cleanMessage,
  collapseProgress,
  conversationAfterError,
  NEAR_BOTTOM_PX,
  isNearBottom,
  isRtlText,
  quickRepliesToShow,
  sendChatMessage,
  userMessage,
  type ChatAnswer,
} from '@/lib/chatbot';

const ANSWER: ChatAnswer = {
  conversationId: 'conv-1',
  reply: 'Fhemtek. Hethom plombiers 9rab lik.',
  category: 'plumbing',
  urgency: 'normal',
  action: 'suggest_providers',
  language: 'derja',
  quickReplies: [],
  summary: null,
  providers: [],
};

describe('cleanMessage', () => {
  it('removes the spaces around the text', () => {
    expect(cleanMessage('  fuite fel robinet \n')).toBe('fuite fel robinet');
  });

  it.each(['', '   ', '\n\t'])('is null for nothing to send (%j)', (text) => {
    expect(cleanMessage(text)).toBeNull();
  });

  it('keeps at most the 1000 characters the server accepts', () => {
    const long = 'a'.repeat(MAX_MESSAGE_LENGTH + 50);
    expect(cleanMessage(long)).toHaveLength(MAX_MESSAGE_LENGTH);
  });
});

describe('sendChatMessage', () => {
  const post = jest.spyOn(api, 'post');

  beforeEach(() => {
    post.mockReset();
    post.mockResolvedValue(ANSWER);
  });

  it('starts a conversation: no conversationId in the body', async () => {
    await expect(sendChatMessage('bonjour', null)).resolves.toBe(ANSWER);
    expect(post).toHaveBeenCalledWith(
      '/api/chat',
      { message: 'bonjour' },
      { signal: undefined, timeoutMs: CHAT_TIMEOUT_MS },
    );
    expect(post.mock.calls[0][1]).not.toHaveProperty('conversationId');
  });

  it('continues a conversation: sends its id with the message', async () => {
    await sendChatMessage('depuis hier', 'conv-1');
    expect(post).toHaveBeenCalledWith(
      '/api/chat',
      { message: 'depuis hier', conversationId: 'conv-1' },
      { signal: undefined, timeoutMs: CHAT_TIMEOUT_MS },
    );
  });

  it('waits 25 seconds for the assistant, longer than the 15 seconds of the other calls', () => {
    expect(CHAT_TIMEOUT_MS).toBe(25_000);
  });
});

describe('the bubbles', () => {
  it('a user bubble is the text of the user', () => {
    expect(userMessage('m1', 'bonjour')).toEqual({ id: 'm1', role: 'user', text: 'bonjour' });
  });

  it('an assistant bubble shows the reply and keeps the whole answer, even with a null summary', () => {
    const bubble = assistantMessage('m2', ANSWER);
    expect(bubble.role).toBe('assistant');
    expect(bubble.text).toBe(ANSWER.reply);
    expect(bubble.answer?.summary).toBeNull();
  });
});

describe('conversationAfterError', () => {
  it('forgets a conversation that the server does not know (404)', () => {
    expect(conversationAfterError('NOT_FOUND', 'conv-1')).toBeNull();
  });

  it.each(['NETWORK_ERROR', 'RATE_LIMITED', 'INTERNAL_ERROR'])(
    'keeps the conversation after %s',
    (code) => {
      expect(conversationAfterError(code, 'conv-1')).toBe('conv-1');
    },
  );
});

describe('isRtlText', () => {
  it.each([
    ['عسلامة', true],
    ['لافابو يقطر', true],
    ['عندي مشكل في robinet الماء', true],
    ['Fuite d eau sous l evier', false],
    ['3andi mochkla fel robinet', false],
    ['J ai faim', false],
    [' 123 ?!', false],
    ['', false],
  ])('%j is rtl: %s', (text, expected) => {
    expect(isRtlText(text)).toBe(expected);
  });
});

describe('quickRepliesToShow', () => {
  const chips = { ...ANSWER, quickReplies: ['Fel 7ammem', 'Fel cuisine'] };
  const asked = [userMessage('m1', 'bonjour'), assistantMessage('m2', chips)];

  it('shows the quick replies of the last assistant bubble', () => {
    expect(quickRepliesToShow(asked, false, null)).toEqual(['Fel 7ammem', 'Fel cuisine']);
  });

  it('shows nothing while a message is sent, after an error, or when the user spoke last', () => {
    expect(quickRepliesToShow(asked, true, null)).toEqual([]);
    expect(quickRepliesToShow(asked, false, 'NETWORK_ERROR')).toEqual([]);
    expect(quickRepliesToShow([...asked, userMessage('m3', 'Fel 7ammem')], false, null)).toEqual(
      [],
    );
  });

  it('shows nothing for an empty list, no chips, or only older bubbles with chips', () => {
    expect(quickRepliesToShow([], false, null)).toEqual([]);
    expect(quickRepliesToShow([assistantMessage('m1', ANSWER)], false, null)).toEqual([]);
    expect(quickRepliesToShow([...asked, assistantMessage('m3', ANSWER)], false, null)).toEqual([]);
  });
});

describe('isNearBottom', () => {
  // A screen 600 high over a list 2000 high: the end is in view at an offset of 1400.
  const at = (y: number, content = 2000, screen = 600) => ({
    contentOffset: { y },
    contentSize: { height: content },
    layoutMeasurement: { height: screen },
  });

  it('is true at the very end', () => {
    expect(isNearBottom(at(1400))).toBe(true);
  });

  it('is true within the threshold, so a tall new bubble under the thumb still follows', () => {
    expect(isNearBottom(at(1400 - NEAR_BOTTOM_PX))).toBe(true);
    expect(isNearBottom(at(1400 - NEAR_BOTTOM_PX - 1))).toBe(false);
  });

  it('is false when the reader scrolled up to reread', () => {
    expect(isNearBottom(at(300))).toBe(false);
    expect(isNearBottom(at(0))).toBe(false);
  });

  it('is true for a list shorter than the screen, and while it bounces past the end', () => {
    expect(isNearBottom(at(0, 400, 600))).toBe(true);
    expect(isNearBottom(at(1450))).toBe(true);
  });

  it('is false when the keyboard shrinks the screen and the reader was not at the end', () => {
    expect(isNearBottom(at(1000, 2000, 300))).toBe(false);
  });
});

describe('collapseProgress', () => {
  it('is 0 at the top and 1 once the large title has scrolled away', () => {
    expect(collapseProgress(0, 120, false)).toBe(0);
    expect(collapseProgress(120, 120, false)).toBe(1);
  });

  it('follows the scroll in between', () => {
    expect(collapseProgress(30, 120, false)).toBeCloseTo(0.25);
    expect(collapseProgress(90, 120, false)).toBeCloseTo(0.75);
  });

  it('stays between 0 and 1 when the list bounces or goes on scrolling', () => {
    expect(collapseProgress(-40, 120, false)).toBe(0);
    expect(collapseProgress(900, 120, false)).toBe(1);
  });

  it('is 0 while the large title is not measured yet', () => {
    expect(collapseProgress(50, 0, false)).toBe(0);
  });

  it('switches at half of the distance with reduce motion, with nothing in between', () => {
    expect(collapseProgress(0, 120, true)).toBe(0);
    expect(collapseProgress(59, 120, true)).toBe(0);
    expect(collapseProgress(60, 120, true)).toBe(1);
    expect(collapseProgress(120, 120, true)).toBe(1);
  });
});
