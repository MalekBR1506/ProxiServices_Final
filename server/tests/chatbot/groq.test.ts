import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GROQ_MAX_HISTORY, GROQ_TIMEOUT_MS, callGroq, retryAfterMs } from '../../lib/chatbot/groq';
import { LLM_ATTEMPTS, LlmError } from '../../lib/chatbot/llm';
import { buildGroqPrompt } from '../../lib/chatbot/groq-prompt';
import { buildContents } from '../../lib/chatbot/prompt';
import type { ChatReply } from '../../lib/chatbot/types';

// `fetch` is replaced by a fake: no network, no key. The fake records every request.
const http = vi.hoisted(() => ({ fetch: vi.fn() }));

const KEY = 'test-groq-key-that-must-never-leak-0123456789';
const MODEL = 'test-groq-model';

const GOOD: ChatReply = {
  reply: 'Mafhoum, mochkla fil robinet. Hethom plombiers 9rab lik.',
  category: 'plumbing',
  urgency: 'normal',
  action: 'suggest_providers',
  language: 'derja',
  safety: 'ok',
};

// A chat completion of Groq whose message is `value` (a string is sent as it is, anything else as JSON).
const completion = (value: unknown, status = 200) =>
  new Response(
    JSON.stringify({
      choices: [
        { message: { content: typeof value === 'string' ? value : JSON.stringify(value) } },
      ],
    }),
    { status },
  );

const contents = buildContents(
  [
    { role: 'USER', content: '3andi fuite fel robinet' },
    { role: 'ASSISTANT', content: 'Mafhoum.' },
  ],
  'w9adech ychadd wa9t?',
);

type Request = { url: string; init: RequestInit; body: Record<string, unknown> };
const request = (call = 0): Request => {
  const [url, init] = http.fetch.mock.calls[call] as [string, RequestInit];
  return { url, init, body: JSON.parse(String(init.body)) };
};

beforeEach(() => {
  http.fetch.mockReset();
  vi.stubGlobal('fetch', http.fetch);
  vi.stubEnv('GROQ_API_KEY', KEY);
  vi.stubEnv('GROQ_MODEL', MODEL);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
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

describe('callGroq: the request to Groq', () => {
  it('posts to the chat completions endpoint of Groq', async () => {
    http.fetch.mockResolvedValue(completion(GOOD));

    await callGroq(contents);

    expect(http.fetch).toHaveBeenCalledTimes(1);
    expect(request().url).toBe('https://api.groq.com/openai/v1/chat/completions');
    expect(request().init.method).toBe('POST');
    expect(request().init.headers).toEqual({
      Authorization: `Bearer ${KEY}`,
      'Content-Type': 'application/json',
    });
  });

  it('sends the model, the system prompt first, then the conversation with the OpenAI roles', async () => {
    http.fetch.mockResolvedValue(completion(GOOD));

    await callGroq(contents);

    const { body } = request();
    expect(body.model).toBe(MODEL);
    expect(body.messages).toEqual([
      { role: 'system', content: buildGroqPrompt('w9adech ychadd wa9t?') },
      { role: 'user', content: '3andi fuite fel robinet' },
      { role: 'assistant', content: 'Mafhoum.' },
      { role: 'user', content: 'w9adech ychadd wa9t?' },
    ]);
  });

  it('asks for a JSON object, with a low temperature and a limit on the answer', async () => {
    http.fetch.mockResolvedValue(completion(GOOD));

    await callGroq(contents);

    const { body } = request();
    expect(body.response_format).toEqual({ type: 'json_object' });
    expect(body.temperature).toBe(0.3);
    expect(body.max_completion_tokens).toBe(1024);
  });

  it('gives the key in the Authorization header and nowhere else', async () => {
    http.fetch.mockResolvedValue(completion(GOOD));

    await callGroq(contents);

    expect(String(request().init.body)).not.toContain(KEY);
    expect(request().url).not.toContain(KEY);
  });

  it('trims the key and the model read from the environment', async () => {
    vi.stubEnv('GROQ_API_KEY', `  ${KEY}\n`);
    vi.stubEnv('GROQ_MODEL', ` ${MODEL} `);
    http.fetch.mockResolvedValue(completion(GOOD));

    await callGroq(contents);

    expect((request().init.headers as Record<string, string>).Authorization).toBe(`Bearer ${KEY}`);
    expect(request().body.model).toBe(MODEL);
  });

  it(`asks for an answer within ${GROQ_TIMEOUT_MS} ms, once for the whole call`, async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout');
    http.fetch
      .mockResolvedValueOnce(completion('not json'))
      .mockResolvedValueOnce(completion(GOOD));

    await callGroq(contents);

    expect(timeout).toHaveBeenCalledTimes(1);
    expect(timeout).toHaveBeenCalledWith(8_000);
    expect(request(0).init.signal).toBeInstanceOf(AbortSignal);
    expect(request(0).init.signal).toBe(request(1).init.signal);
  });
});

describe('callGroq: the answer', () => {
  it('returns a valid answer', async () => {
    http.fetch.mockResolvedValue(completion(GOOD));

    expect(await callGroq(contents)).toEqual(GOOD);
  });

  it('returns only the fields of ChatReply (an extra field of the model is dropped)', async () => {
    http.fetch.mockResolvedValue(completion({ ...GOOD, price: '50 DT', provider: 'Sami' }));

    expect(await callGroq(contents)).toEqual(GOOD);
  });

  it('trims the reply', async () => {
    http.fetch.mockResolvedValue(completion({ ...GOOD, reply: '  Bonjour  ' }));

    expect((await callGroq(contents)).reply).toBe('Bonjour');
  });

  it('asks again once when the answer is not JSON, and returns the second answer', async () => {
    http.fetch
      .mockResolvedValueOnce(completion('Voici la réponse : plomberie'))
      .mockResolvedValueOnce(completion(GOOD));

    expect(await callGroq(contents)).toEqual(GOOD);
    expect(http.fetch).toHaveBeenCalledTimes(2);
  });

  // Groq answers 400 `json_validate_failed` when the model wrote a plain text instead of a JSON object.
  const jsonValidateFailed = () =>
    new Response(
      JSON.stringify({
        error: {
          message: 'Failed to generate JSON.',
          type: 'invalid_request_error',
          code: 'json_validate_failed',
          failed_generation: 'Fhemtek. Chnowa ysir bedhabt ?',
        },
      }),
      { status: 400 },
    );

  it('treats a 400 json_validate_failed as an invalid answer, asks again once and returns the second', async () => {
    http.fetch.mockResolvedValueOnce(jsonValidateFailed()).mockResolvedValueOnce(completion(GOOD));

    expect(await callGroq(contents)).toEqual(GOOD);
    expect(http.fetch).toHaveBeenCalledTimes(2);
  });

  it('fails with invalid_reply, not request_failed, when the second answer is a json_validate_failed too', async () => {
    http.fetch.mockImplementation(async () => jsonValidateFailed());

    const error = await failureOf(callGroq(contents));

    expect(error.kind).toBe('invalid_reply');
    expect(http.fetch).toHaveBeenCalledTimes(LLM_ATTEMPTS);
  });

  it('does not keep the text the model wrote (failed_generation) in the error', async () => {
    http.fetch.mockImplementation(async () => jsonValidateFailed());

    const error = await failureOf(callGroq(contents));

    expect(JSON.stringify(error)).not.toContain('Chnowa');
    expect(error.message).not.toContain('Chnowa');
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
    http.fetch.mockImplementation(async () => completion(bad));

    const error = await failureOf(callGroq(contents));

    expect(error.kind).toBe('invalid_reply');
    expect(http.fetch).toHaveBeenCalledTimes(LLM_ATTEMPTS);
  });

  it.each([
    ['no choices', { choices: [] }],
    ['no choices field', {}],
    ['a message without content', { choices: [{ message: {} }] }],
    ['a content that is not a string', { choices: [{ message: { content: 42 } }] }],
    ['an empty content (cut by the limit)', { choices: [{ message: { content: '' } }] }],
  ])('treats an answer with %s as invalid', async (_name, body) => {
    http.fetch.mockImplementation(async () => new Response(JSON.stringify(body)));

    const error = await failureOf(callGroq(contents));

    expect(error.kind).toBe('invalid_reply');
    expect(http.fetch).toHaveBeenCalledTimes(LLM_ATTEMPTS);
  });
});

describe('callGroq: failures', () => {
  it.each([
    ['GROQ_API_KEY is empty', 'GROQ_API_KEY', ''],
    ['GROQ_API_KEY is only spaces', 'GROQ_API_KEY', '   '],
    ['GROQ_MODEL is empty', 'GROQ_MODEL', ''],
    ['GROQ_MODEL is only spaces', 'GROQ_MODEL', '  '],
  ])('is not configured when %s, and does not call Groq', async (_name, variable, value) => {
    vi.stubEnv(variable, value);

    const error = await failureOf(callGroq(contents));

    expect(error.kind).toBe('not_configured');
    expect(http.fetch).not.toHaveBeenCalled();
  });

  it('is not configured when the variables do not exist at all', async () => {
    vi.stubEnv('GROQ_API_KEY', undefined);
    vi.stubEnv('GROQ_MODEL', undefined);

    expect((await failureOf(callGroq(contents))).kind).toBe('not_configured');
    expect(http.fetch).not.toHaveBeenCalled();
  });

  it.each([400, 401, 500, 503])(
    'fails with request_failed and the status %i, without asking again',
    async (status) => {
      http.fetch.mockImplementation(async () => new Response('{"error":{}}', { status }));

      const error = await failureOf(callGroq(contents));

      expect(error.kind).toBe('request_failed');
      expect(error.status).toBe(status);
      expect(http.fetch).toHaveBeenCalledTimes(1);
    },
  );

  it('fails with request_failed when the network is down (no status)', async () => {
    http.fetch.mockRejectedValue(new TypeError('fetch failed'));

    const error = await failureOf(callGroq(contents));

    expect(error.kind).toBe('request_failed');
    expect(error.status).toBeUndefined();
    expect(http.fetch).toHaveBeenCalledTimes(1);
  });

  it('fails with request_failed when a successful answer is not JSON at all', async () => {
    http.fetch.mockImplementation(async () => new Response('<html>bad gateway</html>'));

    const error = await failureOf(callGroq(contents));

    expect(error.kind).toBe('request_failed');
    expect(http.fetch).toHaveBeenCalledTimes(1);
  });

  it('fails with timeout when the deadline passes', async () => {
    const controller = new AbortController();
    vi.spyOn(AbortSignal, 'timeout').mockReturnValue(controller.signal);
    http.fetch.mockImplementation(
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () =>
            reject(new DOMException('aborted', 'AbortError')),
          );
        }),
    );

    const pending = failureOf(callGroq(contents));
    controller.abort();
    const error = await pending;

    expect(error.kind).toBe('timeout');
    expect(http.fetch).toHaveBeenCalledTimes(1);
  });

  it('does not ask again after the deadline, even if the first answer was invalid', async () => {
    const controller = new AbortController();
    vi.spyOn(AbortSignal, 'timeout').mockReturnValue(controller.signal);
    http.fetch.mockImplementation(async () => {
      controller.abort();
      throw new DOMException('aborted', 'AbortError');
    });

    expect((await failureOf(callGroq(contents))).kind).toBe('timeout');
    expect(http.fetch).toHaveBeenCalledTimes(1);
  });

  it('never puts the key, the model, the message or the network error in the error it throws', async () => {
    http.fetch.mockRejectedValue(
      Object.assign(new Error(`Bearer ${KEY} for 3andi fuite fel robinet`), { status: 401 }),
    );

    const error = await failureOf(callGroq(contents));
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

describe('callGroq: the limit of tokens (429)', () => {
  const tooMany = (retryAfter?: string) =>
    new Response('{}', {
      status: 429,
      headers: retryAfter === undefined ? {} : { 'retry-after': retryAfter },
    });

  it('waits the time asked by Groq when it is short, then asks again once', async () => {
    vi.useFakeTimers();
    http.fetch.mockResolvedValueOnce(tooMany('1')).mockResolvedValueOnce(completion(GOOD));

    const promise = callGroq(contents);
    await vi.advanceTimersByTimeAsync(1_000);

    await expect(promise).resolves.toEqual(GOOD);
    expect(http.fetch).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });

  it('fails at once with rate_limited when the wait is too long', async () => {
    http.fetch.mockResolvedValue(tooMany('30'));

    const error = await failureOf(callGroq(contents));

    expect(error.kind).toBe('rate_limited');
    expect(error.status).toBe(429);
    expect(http.fetch).toHaveBeenCalledTimes(1);
  });

  it('fails at once when Groq does not say how long to wait', async () => {
    http.fetch.mockResolvedValue(tooMany());

    expect((await failureOf(callGroq(contents))).kind).toBe('rate_limited');
    expect(http.fetch).toHaveBeenCalledTimes(1);
  });

  it('gives up after one wait when the second answer is a 429 too', async () => {
    vi.useFakeTimers();
    http.fetch.mockResolvedValue(tooMany('1'));

    const promise = failureOf(callGroq(contents));
    await vi.advanceTimersByTimeAsync(1_000);

    expect((await promise).kind).toBe('rate_limited');
    expect(http.fetch).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });

  it('reads retry-after in seconds', () => {
    expect(retryAfterMs(tooMany('1.5'))).toBe(1_500);
    expect(retryAfterMs(tooMany('0'))).toBe(0);
    expect(retryAfterMs(tooMany('soon'))).toBeNull();
    expect(retryAfterMs(tooMany())).toBeNull();
  });
});

describe('callGroq: a short prompt', () => {
  it('sends at most the latest messages of the history', async () => {
    http.fetch.mockResolvedValue(completion(GOOD));
    const long = Array.from({ length: 10 }, (_, index) => ({
      role: index % 2 === 0 ? ('USER' as const) : ('ASSISTANT' as const),
      content: `message ${index}`,
    }));

    await callGroq(buildContents(long, 'la suite'));

    const messages = request().body.messages as { role: string }[];
    expect(messages).toHaveLength(1 + GROQ_MAX_HISTORY + 1);
  });

  it('chooses the prompt from the message of the client, not from the script correction', async () => {
    http.fetch.mockResolvedValue(completion(GOOD));
    const hint =
      "\n\n[Correction: your last reply used Latin letters. The client's last message is in Arabic letters, so write ...]";

    await callGroq(buildContents([], `عندي مشكل فل ماء${hint}`));

    const [system] = request().body.messages as { content: string }[];
    expect(system.content).toBe(buildGroqPrompt('عندي مشكل فل ماء'));
  });
});
