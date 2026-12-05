import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { POST } from '@/app/api/chat/route';
import { signToken } from '@/lib/auth/session';
import { SYSTEM_PROMPT } from '@/lib/chatbot/prompt';

// No database and no Gemini: Prisma gives the user of the token, and the SDK is a fake that records
// what the route sends to it. Everything between them (the guard, the validation, the masking, the
// prompt, the validation of the answer) is the real code.
const db = vi.hoisted(() => ({ users: [] as Record<string, unknown>[] }));
const prismaMock = vi.hoisted(() => ({ user: { findUnique: vi.fn() } }));
vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }));

const sdk = vi.hoisted(() => ({ generateContent: vi.fn() }));
vi.mock('@google/genai', () => ({
  GoogleGenAI: class {
    models = { generateContent: sdk.generateContent };
  },
}));

const SECRET = 'test-secret-for-chat-route-tests-0123456789abcdef';
const KEY = 'test-key-that-must-never-leak-0123456789';
const MODEL = 'test-model-name';

const GOOD = {
  reply: 'Mafhoum, mochkla fil robinet. Hethom plombiers 9rab lik.',
  category: 'plumbing',
  urgency: 'normal',
  action: 'suggest_providers',
  language: 'derja',
};

function person(id: string, role: string) {
  return {
    id,
    name: `User ${id}`,
    email: `${id}@proxiservice.tn`,
    phone: '+21622123456',
    role,
    providerProfile: role === 'PROVIDER' ? { status: 'APPROVED' } : null,
    createdAt: new Date('2026-12-01T10:00:00Z'),
  };
}

let errorLog: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  vi.stubEnv('JWT_SECRET', SECRET);
  vi.stubEnv('LLM_API_KEY', KEY);
  vi.stubEnv('LLM_MODEL', MODEL);
  db.users = [
    person('client-1', 'CLIENT'),
    person('provider-1', 'PROVIDER'),
    person('admin-1', 'ADMIN'),
  ];
  prismaMock.user.findUnique.mockReset().mockImplementation(async ({ where, select }) => {
    const row = db.users.find((candidate) => candidate.id === where.id);
    return row
      ? Object.fromEntries(Object.keys(select).map((key) => [key, row[key] ?? null]))
      : null;
  });
  sdk.generateContent.mockReset().mockResolvedValue({ text: JSON.stringify(GOOD) });
  errorLog = vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

async function send(body: unknown, userId: string | null = 'client-1', role = 'CLIENT') {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (userId)
    headers.Authorization = `Bearer ${await signToken({ userId, role: role as 'CLIENT' })}`;
  return POST(
    new Request('http://localhost/api/chat', {
      method: 'POST',
      headers,
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
  );
}

// What the route sent to Gemini: the text of every message of `contents`.
function sentTexts(): string[] {
  const { contents } = sdk.generateContent.mock.calls[0][0] as {
    contents: { role: string; parts: { text: string }[] }[];
  };
  return contents.flatMap((content) => content.parts.map((part) => part.text));
}

describe('POST /api/chat: the answer', () => {
  it('answers 200 with the reply, the category, the urgency, the action and the language', async () => {
    const response = await send({ message: '3andi fuite fel robinet' });

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('content-type')).toMatch(/application\/json/);
    expect(await response.json()).toEqual(GOOD);
  });

  it('gives exactly these five fields, nothing of the model that is not in the contract', async () => {
    sdk.generateContent.mockResolvedValue({ text: JSON.stringify({ ...GOOD, secret: 'x' }) });

    const body = await (await send({ message: 'bonjour' })).json();

    expect(Object.keys(body).sort()).toEqual([
      'action',
      'category',
      'language',
      'reply',
      'urgency',
    ]);
  });

  it.each([
    ['client-1', 'CLIENT'],
    ['provider-1', 'PROVIDER'],
    ['admin-1', 'ADMIN'],
  ])('is open to %s (any logged in user)', async (userId, role) => {
    expect((await send({ message: 'bonjour' }, userId, role)).status).toBe(200);
  });

  it('sends the system prompt and the message to the model, and no history', async () => {
    await send({ message: '  3andi fuite fel robinet  ' });

    expect(sdk.generateContent.mock.calls[0][0].config.systemInstruction).toBe(SYSTEM_PROMPT);
    expect(sentTexts()).toEqual(['3andi fuite fel robinet']);
  });

  it('accepts lat and lng', async () => {
    const response = await send({ message: 'bonjour', lat: 36.8, lng: 10.18 });

    expect(response.status).toBe(200);
  });

  it('accepts a conversationId and ignores it for now (step 3 will use it)', async () => {
    const response = await send({
      message: 'bonjour',
      conversationId: 'cmxa7cnlr0000moercod3ldxi',
    });

    expect(response.status).toBe(200);
    expect(sentTexts()).toEqual(['bonjour']);
    expect(await response.json()).not.toHaveProperty('conversationId');
  });
});

describe('POST /api/chat: privacy', () => {
  it('masks phone numbers and e-mails BEFORE the text goes to the model', async () => {
    await send({
      message: 'Appelez-moi au 22 123 456 ou écrivez à amine@proxiservice.tn, fuite fel robinet',
    });

    expect(sentTexts()).toEqual(['Appelez-moi au [phone] ou écrivez à [email], fuite fel robinet']);
    expect(JSON.stringify(sdk.generateContent.mock.calls)).not.toMatch(/22 123 456|amine@/);
  });

  it('does not send the user, the position or the id of the conversation to the model', async () => {
    await send({ message: 'bonjour', lat: 36.8123, lng: 10.1987, conversationId: 'abc123' });

    const sent = JSON.stringify(sdk.generateContent.mock.calls[0][0]);
    expect(sent).not.toMatch(/36\.8123|10\.1987|abc123|client-1|proxiservice\.tn/);
  });
});

describe('POST /api/chat: who may call it', () => {
  it.each([
    ['no token', null],
    ['a deleted user', 'deleted-user'],
  ])('answers 401 to %s, and does not call the model', async (_name, userId) => {
    const response = await send({ message: 'bonjour' }, userId);

    expect(response.status).toBe(401);
    expect(response.headers.get('www-authenticate')).toBe('Bearer');
    expect((await response.json()).error.code).toBe('UNAUTHENTICATED');
    expect(sdk.generateContent).not.toHaveBeenCalled();
  });

  it('answers 401 to a garbage token', async () => {
    const response = await POST(
      new Request('http://localhost/api/chat', {
        method: 'POST',
        headers: { Authorization: 'Bearer garbage', 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: 'bonjour' }),
      }),
    );

    expect(response.status).toBe(401);
    expect(sdk.generateContent).not.toHaveBeenCalled();
  });

  it('answers 401 before it looks at the body (a bad body does not say anything to a stranger)', async () => {
    const response = await send('not json', null);

    expect(response.status).toBe(401);
  });

  it('refuses a suspended provider (their token no longer works)', async () => {
    db.users.push({
      ...person('provider-suspended', 'PROVIDER'),
      providerProfile: { status: 'SUSPENDED' },
    });

    const response = await send({ message: 'bonjour' }, 'provider-suspended', 'PROVIDER');

    expect(response.status).toBe(401);
    expect(sdk.generateContent).not.toHaveBeenCalled();
  });
});

describe('POST /api/chat: 400', () => {
  it.each([
    ['not JSON', 'not json', { body: 'Must be valid JSON' }],
    ['a JSON list', '[1]', { body: 'Must be a JSON object' }],
    ['no message', {}, { message: 'Required' }],
    ['an empty message', { message: '   ' }, { message: 'Must not be empty' }],
    [
      'a message of 1001 characters',
      { message: 'a'.repeat(1001) },
      { message: 'Must be at most 1000 characters' },
    ],
    [
      'lat without lng',
      { message: 'bonjour', lat: 36.8 },
      { lng: 'lat and lng must be sent together' },
    ],
    [
      'a latitude out of range',
      { message: 'bonjour', lat: 91, lng: 10 },
      { lat: 'Must be at most 90' },
    ],
  ])('answers 400 for %s, and does not call the model', async (_name, body, fields) => {
    const response = await send(body);

    expect(response.status).toBe(400);
    expect(response.headers.get('cache-control')).toBe('no-store');
    const json = await response.json();
    expect(json.error.code).toBe('VALIDATION_ERROR');
    expect(json.error.fields).toEqual(fields);
    expect(sdk.generateContent).not.toHaveBeenCalled();
  });
});

describe('POST /api/chat: 503 when the assistant can not answer', () => {
  const UNAVAILABLE = {
    error: { code: 'ASSISTANT_UNAVAILABLE', message: 'The assistant is not available now.' },
  };

  it.each([
    ['the key is empty', () => vi.stubEnv('LLM_API_KEY', '')],
    ['the model is empty', () => vi.stubEnv('LLM_MODEL', '')],
    [
      'Gemini refuses',
      () =>
        sdk.generateContent.mockRejectedValue(Object.assign(new Error('boom'), { status: 403 })),
    ],
    [
      'Gemini is unreachable',
      () => sdk.generateContent.mockRejectedValue(new TypeError('fetch failed')),
    ],
    [
      'the model answers with garbage twice',
      () => sdk.generateContent.mockResolvedValue({ text: 'blah' }),
    ],
    [
      'the model answers with a category that does not exist',
      () =>
        sdk.generateContent.mockResolvedValue({
          text: JSON.stringify({ ...GOOD, category: 'gardening' }),
        }),
    ],
  ])('answers 503 ASSISTANT_UNAVAILABLE when %s', async (_name, setUp) => {
    setUp();

    const response = await send({ message: 'bonjour' });

    expect(response.status).toBe(503);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual(UNAVAILABLE);
  });

  it('says nothing about the key, the model or the message in the answer', async () => {
    sdk.generateContent.mockRejectedValue(Object.assign(new Error(`key ${KEY}`), { status: 401 }));

    const text = await (await send({ message: 'fuite secrete 22 123 456' })).text();

    expect(text).not.toContain(KEY);
    expect(text).not.toContain(MODEL);
    expect(text).not.toContain('fuite');
    expect(text).not.toContain('22 123 456');
  });

  it('logs the kind and the status of the failure, and never the message, the key or the model', async () => {
    sdk.generateContent.mockRejectedValue(Object.assign(new Error(`key ${KEY}`), { status: 429 }));

    await send({ message: 'fuite secrete 22 123 456 amine@proxiservice.tn' });

    expect(errorLog).toHaveBeenCalledTimes(1);
    expect(errorLog.mock.calls[0][1]).toEqual({ kind: 'request_failed', status: 429 });
    const logged = JSON.stringify(errorLog.mock.calls);
    expect(logged).not.toContain(KEY);
    expect(logged).not.toContain(MODEL);
    expect(logged).not.toMatch(/fuite|secrete|22 123 456|amine@/);
  });

  it('does not log when everything works', async () => {
    await send({ message: 'bonjour' });

    expect(errorLog).not.toHaveBeenCalled();
  });
});
