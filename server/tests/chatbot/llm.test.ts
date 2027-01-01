import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GEMINI_TIMEOUT_MS, LLM_ATTEMPTS, LlmError, callModel } from '../../lib/chatbot/llm';
import { buildContents, SYSTEM_PROMPT } from '../../lib/chatbot/prompt';
import { chatReplyJsonSchema, type ChatReply } from '../../lib/chatbot/types';

// The SDK is replaced by a fake: no network, no key. The fake records how it was built and called.
const sdk = vi.hoisted(() => ({
  generateContent: vi.fn(),
  constructed: [] as unknown[],
}));

vi.mock('@google/genai', () => ({
  GoogleGenAI: class {
    models = { generateContent: sdk.generateContent };
    constructor(options: unknown) {
      sdk.constructed.push(options);
    }
  },
}));

const KEY = 'test-key-that-must-never-leak-0123456789';
const MODEL = 'test-model-name';

const GOOD: ChatReply = {
  reply: 'Mafhoum, mochkla fil robinet. Hethom plombiers 9rab lik.',
  category: 'plumbing',
  urgency: 'normal',
  action: 'suggest_providers',
  language: 'derja',
  safety: 'ok',
};
const answer = (value: unknown) => ({
  text: typeof value === 'string' ? value : JSON.stringify(value),
});

const contents = buildContents([], '3andi fuite fel robinet');

beforeEach(() => {
  sdk.generateContent.mockReset();
  sdk.constructed.length = 0;
  vi.stubEnv('LLM_API_KEY', KEY);
  vi.stubEnv('LLM_MODEL', MODEL);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

async function failureOf(promise: Promise<unknown>): Promise<LlmError> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(LlmError);
    return error as LlmError;
  }
  throw new Error('the call succeeded but must fail');
}

describe('callModel: the request to Gemini', () => {
  it('sends the model, the system prompt, the conversation and the JSON schema', async () => {
    sdk.generateContent.mockResolvedValue(answer(GOOD));

    await callModel(contents);

    expect(sdk.generateContent).toHaveBeenCalledTimes(1);
    const request = sdk.generateContent.mock.calls[0][0];
    expect(request.model).toBe(MODEL);
    expect(request.contents).toEqual(contents);
    expect(request.config.systemInstruction).toBe(SYSTEM_PROMPT);
    expect(request.config.responseMimeType).toBe('application/json');
    expect(request.config.responseJsonSchema).toBe(chatReplyJsonSchema);
    expect(request.config.thinkingConfig).toEqual({ thinkingBudget: 0 });
    expect(request.config.abortSignal).toBeInstanceOf(AbortSignal);
  });

  it('gives the key to the SDK and to nothing else', async () => {
    sdk.generateContent.mockResolvedValue(answer(GOOD));

    await callModel(contents);

    expect(sdk.constructed).toEqual([{ apiKey: KEY }]);
    expect(JSON.stringify(sdk.generateContent.mock.calls)).not.toContain(KEY);
  });

  it('trims the key and the model read from the environment', async () => {
    vi.stubEnv('LLM_API_KEY', `  ${KEY}\n`);
    vi.stubEnv('LLM_MODEL', ` ${MODEL} `);
    sdk.generateContent.mockResolvedValue(answer(GOOD));

    await callModel(contents);

    expect(sdk.constructed).toEqual([{ apiKey: KEY }]);
    expect(sdk.generateContent.mock.calls[0][0].model).toBe(MODEL);
  });

  it(`asks for an answer within ${GEMINI_TIMEOUT_MS} ms, once for the whole call`, async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout');
    sdk.generateContent
      .mockResolvedValueOnce(answer('not json'))
      .mockResolvedValueOnce(answer(GOOD));

    await callModel(contents);

    expect(timeout).toHaveBeenCalledTimes(1);
    expect(timeout).toHaveBeenCalledWith(8_000);
    const [first, second] = sdk.generateContent.mock.calls;
    expect(first[0].config.abortSignal).toBe(second[0].config.abortSignal);
  });
});

describe('callModel: the answer', () => {
  it('returns a valid answer', async () => {
    sdk.generateContent.mockResolvedValue(answer(GOOD));

    expect(await callModel(contents)).toEqual(GOOD);
  });

  it('returns only the fields of ChatReply (an extra field of the model is dropped)', async () => {
    sdk.generateContent.mockResolvedValue(answer({ ...GOOD, price: '50 DT', provider: 'Sami' }));

    expect(await callModel(contents)).toEqual(GOOD);
  });

  it('trims the reply', async () => {
    sdk.generateContent.mockResolvedValue(answer({ ...GOOD, reply: '  Bonjour  ' }));

    expect((await callModel(contents)).reply).toBe('Bonjour');
  });

  it('accepts a null category when the action is answer', async () => {
    const reply = { ...GOOD, category: null, action: 'answer' };
    sdk.generateContent.mockResolvedValue(answer(reply));

    expect(await callModel(contents)).toEqual(reply);
  });

  it('asks again once when the answer is not JSON, and returns the second answer', async () => {
    sdk.generateContent
      .mockResolvedValueOnce(answer('Voici la réponse : plomberie'))
      .mockResolvedValueOnce(answer(GOOD));

    expect(await callModel(contents)).toEqual(GOOD);
    expect(sdk.generateContent).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['a category that does not exist', { ...GOOD, category: 'made-up-trade' }],
    ['a missing field', { reply: 'Bonjour', category: null, urgency: 'low', action: 'answer' }],
    ['an empty reply', { ...GOOD, reply: '   ' }],
    ['a reply that is too long', { ...GOOD, reply: 'a'.repeat(601) }],
    ['an urgency that does not exist', { ...GOOD, urgency: 'critical' }],
    ['ask_more with a category', { ...GOOD, action: 'ask_more' }],
    ['suggest_providers without a category', { ...GOOD, category: null }],
    ['a list instead of an object', [GOOD]],
    ['null', null],
  ])('asks again when the answer has %s, then fails with invalid_reply', async (_name, bad) => {
    sdk.generateContent.mockResolvedValue(answer(bad));

    const error = await failureOf(callModel(contents));

    expect(error.kind).toBe('invalid_reply');
    expect(sdk.generateContent).toHaveBeenCalledTimes(LLM_ATTEMPTS);
  });

  it('never asks more than twice', async () => {
    sdk.generateContent.mockResolvedValue(answer('nope'));

    await failureOf(callModel(contents));

    expect(sdk.generateContent).toHaveBeenCalledTimes(2);
  });

  it('treats an answer with no text (blocked by Gemini) as invalid', async () => {
    sdk.generateContent.mockResolvedValue({ text: undefined });

    const error = await failureOf(callModel(contents));

    expect(error.kind).toBe('invalid_reply');
  });
});

describe('callModel: failures', () => {
  it.each([
    ['LLM_API_KEY is empty', 'LLM_API_KEY', ''],
    ['LLM_API_KEY is only spaces', 'LLM_API_KEY', '   '],
    ['LLM_MODEL is empty', 'LLM_MODEL', ''],
    ['LLM_MODEL is only spaces', 'LLM_MODEL', '  '],
  ])('is not configured when %s, and does not call Gemini', async (_name, variable, value) => {
    vi.stubEnv(variable, value);

    const error = await failureOf(callModel(contents));

    expect(error.kind).toBe('not_configured');
    expect(sdk.generateContent).not.toHaveBeenCalled();
    expect(sdk.constructed).toEqual([]);
  });

  it('is not configured when the variables do not exist at all', async () => {
    vi.stubEnv('LLM_API_KEY', undefined);
    vi.stubEnv('LLM_MODEL', undefined);

    expect((await failureOf(callModel(contents))).kind).toBe('not_configured');
  });

  it('fails with request_failed and the status when Gemini refuses, without asking again', async () => {
    sdk.generateContent.mockRejectedValue(Object.assign(new Error('quota'), { status: 429 }));

    const error = await failureOf(callModel(contents));

    expect(error.kind).toBe('request_failed');
    expect(error.status).toBe(429);
    expect(sdk.generateContent).toHaveBeenCalledTimes(1);
  });

  it('fails with request_failed when the network is down (no status)', async () => {
    sdk.generateContent.mockRejectedValue(new TypeError('fetch failed'));

    const error = await failureOf(callModel(contents));

    expect(error.kind).toBe('request_failed');
    expect(error.status).toBeUndefined();
  });

  it('fails with timeout when the deadline passes', async () => {
    const controller = new AbortController();
    vi.spyOn(AbortSignal, 'timeout').mockReturnValue(controller.signal);
    sdk.generateContent.mockImplementation(
      ({ config }: { config: { abortSignal: AbortSignal } }) =>
        new Promise((_resolve, reject) => {
          config.abortSignal.addEventListener('abort', () =>
            reject(new DOMException('aborted', 'AbortError')),
          );
        }),
    );

    const pending = failureOf(callModel(contents));
    controller.abort();
    const error = await pending;

    expect(error.kind).toBe('timeout');
    expect(sdk.generateContent).toHaveBeenCalledTimes(1);
  });

  it('does not ask again after the deadline, even if the first answer was invalid', async () => {
    const controller = new AbortController();
    vi.spyOn(AbortSignal, 'timeout').mockReturnValue(controller.signal);
    sdk.generateContent.mockImplementation(async () => {
      controller.abort();
      throw new DOMException('aborted', 'AbortError');
    });

    expect((await failureOf(callModel(contents))).kind).toBe('timeout');
    expect(sdk.generateContent).toHaveBeenCalledTimes(1);
  });

  it('never puts the key, the model, the message or the SDK error in the error it throws', async () => {
    const secretInside = `Bearer ${KEY} for 3andi fuite fel robinet`;
    sdk.generateContent.mockRejectedValue(Object.assign(new Error(secretInside), { status: 401 }));

    const error = await failureOf(callModel(contents));
    const everything = [
      error.message,
      error.stack ?? '',
      JSON.stringify(error),
      String(error.cause),
    ].join('\n');

    expect(everything).not.toContain(KEY);
    expect(everything).not.toContain('fuite');
    expect(everything).not.toContain(MODEL);
    expect(error.cause).toBeUndefined();
  });
});
