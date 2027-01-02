import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { POST } from '@/app/api/chat/route';
import { signToken } from '@/lib/auth/session';
import { NO_PROVIDER_REPLY } from '@/lib/chatbot/no-providers';
import { SYSTEM_PROMPT } from '@/lib/chatbot/prompt';
import type { ChatLanguage } from '@/lib/chatbot/types';
import { whenChips, whenVariant } from '@/lib/chatbot/when';
import { resetRateLimits } from '@/lib/rate-limit';

// No database and no Gemini. Prisma is a fake that keeps users, conversations and messages in memory
// (and does what the real queries ask: filter, order, take), and the SDK is a fake that records what
// the route sends to it. Everything between them (the guard, the validation, the masking, the
// conversation, the prompt, the validation of the answer) is the real code.
type Message = {
  id: string;
  conversationId: string;
  role: 'USER' | 'ASSISTANT';
  content: string;
  flag: string | null;
  createdAt: Date;
};

const db = vi.hoisted(() => ({
  users: [] as Record<string, unknown>[],
  conversations: [] as { id: string; userId: string | null }[],
  messages: [] as {
    id: string;
    conversationId: string;
    role: 'USER' | 'ASSISTANT';
    content: string;
    flag: string | null;
    createdAt: Date;
  }[],
  clock: 0,
  counter: 0,
  // One second after the one before, so the order of the messages is the order they were saved in.
  add(conversationId: string, role: 'USER' | 'ASSISTANT', content: string): string {
    db.clock += 1;
    db.counter += 1;
    const id = `msg-${String(db.counter).padStart(4, '0')}`;
    db.messages.push({
      id,
      conversationId,
      role,
      content,
      flag: null,
      createdAt: new Date(Date.UTC(2026, 11, 5, 10, 0, 0) + db.clock * 1000),
    });
    return id;
  },
}));

type OrderBy = Record<string, 'asc' | 'desc'>[];

const prismaMock = vi.hoisted(() => ({
  user: { findUnique: vi.fn() },
  chatConversation: {
    findFirst: vi.fn(async ({ where }: { where: { id: string; userId?: string } }) => {
      const found = db.conversations.find(
        (conversation) =>
          conversation.id === where.id &&
          (where.userId === undefined || conversation.userId === where.userId),
      );
      return found ? { id: found.id } : null;
    }),
    create: vi.fn(
      async ({
        data,
      }: {
        data: {
          userId: string;
          messages: { create: { role: 'USER' | 'ASSISTANT'; content: string } };
        };
      }) => {
        const id = `conv-${db.conversations.length + 1}`;
        db.conversations.push({ id, userId: data.userId });
        const messageId = db.add(id, data.messages.create.role, data.messages.create.content);
        return { id, messages: [{ id: messageId }] };
      },
    ),
  },
  chatMessage: {
    findMany: vi.fn(
      async ({
        where,
        orderBy,
        take,
      }: {
        where: { conversationId: string };
        orderBy: OrderBy;
        take: number;
      }) => {
        const rows: Message[] = db.messages.filter(
          (message) => message.conversationId === where.conversationId,
        );
        rows.sort((a, b) => {
          for (const order of orderBy) {
            const [field, direction] = Object.entries(order)[0] as [
              'createdAt' | 'id',
              'asc' | 'desc',
            ];
            const left = field === 'createdAt' ? a.createdAt.getTime() : a.id;
            const right = field === 'createdAt' ? b.createdAt.getTime() : b.id;
            if (left < right) return direction === 'asc' ? -1 : 1;
            if (left > right) return direction === 'asc' ? 1 : -1;
          }
          return 0;
        });
        return rows.slice(0, take).map(({ role, content }) => ({ role, content }));
      },
    ),
    create: vi.fn(
      async ({
        data,
      }: {
        data: { conversationId: string; role: 'USER' | 'ASSISTANT'; content: string };
      }) => {
        return { id: db.add(data.conversationId, data.role, data.content) };
      },
    ),
    update: vi.fn(async ({ where, data }: { where: { id: string }; data: { flag: string } }) => {
      const message = db.messages.find((candidate) => candidate.id === where.id);
      if (!message) throw new Error('no such message');
      message.flag = data.flag;
      return { id: message.id };
    }),
  },
}));
vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }));

// Rania's search of providers is replaced too: it is tested on its own (tests/search). Here only what the
// route does with its result matters. By default it finds one provider.
const search = vi.hoisted(() => ({ searchProviders: vi.fn() }));
vi.mock('@/lib/search/query', () => ({ searchProviders: search.searchProviders }));

const sdk = vi.hoisted(() => ({ generateContent: vi.fn() }));
vi.mock('@google/genai', () => ({
  GoogleGenAI: class {
    models = { generateContent: sdk.generateContent };
  },
}));

// The backup provider (Groq) is called with `fetch`: replaced by a fake, so no test goes to the network.
const groq = vi.hoisted(() => ({ fetch: vi.fn() }));

const SECRET = 'test-secret-for-chat-route-tests-0123456789abcdef';
const KEY = 'test-key-that-must-never-leak-0123456789';
const MODEL = 'test-model-name';
const GROQ_KEY = 'test-groq-key-that-must-never-leak-0123456789';
const GROQ_MODEL = 'test-groq-model-name';

const GOOD = {
  reply: 'Mafhoum, mochkla fil robinet. Hethom plombiers 9rab lik.',
  category: 'plumbing',
  urgency: 'normal',
  action: 'suggest_providers',
  language: 'derja',
  safety: 'ok',
};
// The one provider that the search finds by default, and what the app gets for it.
const SUGGESTED_BY_DEFAULT = {
  id: 'p0',
  name: 'Provider p0',
  rating: 4.5,
  reviewCount: 10,
  distanceKm: null,
  priceMin: 40,
  reasons: [],
  freeAt: null,
};
// What the route answers: the same without `safety` (it is for the server and the admin), with the two
// optional fields always there (a list and null when the model sent none), and the id of the conversation.
// The "Waktech ?" chips come with a list of providers only.
const GOOD_CHIPS_FOR = (reply: Record<string, unknown>) =>
  reply.action === 'suggest_providers'
    ? whenChips(whenVariant(reply.language as ChatLanguage, String(reply.reply)))
    : null;
const forTheApp = (reply: Record<string, unknown>) => ({
  ...Object.fromEntries(Object.entries(reply).filter(([key]) => key !== 'safety')),
  quickReplies: reply.quickReplies ?? [],
  summary: reply.summary ?? null,
  // The providers of the search: the search is mocked and finds ONE provider (SUGGESTED_BY_DEFAULT) unless a
  // test says otherwise, so a suggest_providers answer keeps its reply.
  providers: [SUGGESTED_BY_DEFAULT],
  need: null,
  whenChips: GOOD_CHIPS_FOR(reply),
  providerId: null,
  messageId: expect.any(String),
});
const ANSWER = { ...forTheApp(GOOD), conversationId: expect.any(String) };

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
let infoLog: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  resetRateLimits();
  vi.stubEnv('JWT_SECRET', SECRET);
  vi.stubEnv('LLM_API_KEY', KEY);
  vi.stubEnv('LLM_MODEL', MODEL);
  vi.stubEnv('GROQ_API_KEY', GROQ_KEY);
  vi.stubEnv('GROQ_MODEL', GROQ_MODEL);
  // By default Groq is down: a test that needs it to answer says so.
  groq.fetch.mockReset().mockRejectedValue(new TypeError('fetch failed'));
  vi.stubGlobal('fetch', groq.fetch);
  db.users = [
    person('client-1', 'CLIENT'),
    person('provider-1', 'PROVIDER'),
    person('admin-1', 'ADMIN'),
  ];
  db.conversations = [];
  db.messages = [];
  db.clock = 0;
  db.counter = 0;
  for (const mock of [
    prismaMock.chatConversation.findFirst,
    prismaMock.chatConversation.create,
    prismaMock.chatMessage.findMany,
    prismaMock.chatMessage.create,
    prismaMock.chatMessage.update,
  ]) {
    mock.mockClear();
  }
  prismaMock.user.findUnique.mockReset().mockImplementation(async ({ where, select }) => {
    const row = db.users.find((candidate) => candidate.id === where.id);
    return row
      ? Object.fromEntries(Object.keys(select).map((key) => [key, row[key] ?? null]))
      : null;
  });
  sdk.generateContent.mockReset().mockResolvedValue({ text: JSON.stringify(GOOD) });
  search.searchProviders.mockReset().mockResolvedValue({ items: [found('p0', 4.5)] });
  errorLog = vi.spyOn(console, 'error').mockImplementation(() => {});
  infoLog = vi.spyOn(console, 'info').mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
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

type Sent = { role: string; text: string };

// What the route sent to Gemini in its `call`-th request: the role and the text of every message.
function sent(call = 0): Sent[] {
  const { contents } = sdk.generateContent.mock.calls[call][0] as {
    contents: { role: string; parts: { text: string }[] }[];
  };
  return contents.flatMap((content) =>
    content.parts.map((part) => ({ role: content.role, text: part.text })),
  );
}
const sentTexts = (call = 0) => sent(call).map((message) => message.text);

// A conversation that already exists, with `count` messages that alternate USER / ASSISTANT:
// "m01" (user), "m02" (assistant), "m03" (user)...
function seedConversation(id: string, userId: string | null, count: number) {
  db.conversations.push({ id, userId });
  for (let index = 1; index <= count; index += 1) {
    db.add(id, index % 2 === 1 ? 'USER' : 'ASSISTANT', `m${String(index).padStart(2, '0')}`);
  }
}

const stored = (conversationId: string) =>
  db.messages
    .filter((message) => message.conversationId === conversationId)
    .map(({ role, content }) => ({ role, content }));

// The search item of Rania's searchProviders: the fields the chatbot reads, and some it must not pass on.
function found(id: string, ratingAvg: number, extra: Record<string, unknown> = {}) {
  return {
    id,
    name: `Provider ${id}`,
    bio: 'secret bio',
    delegation: 'Ben Arous',
    latitude: 36.75,
    longitude: 10.22,
    ratingAvg,
    ratingCount: 10,
    categories: [],
    services: [
      { id: `${id}-a`, title: 'A', priceMin: 60, priceMax: 90, durationMin: 60 },
      { id: `${id}-b`, title: 'B', priceMin: 40, priceMax: null, durationMin: 30 },
    ],
    email: 'leak@proxiservice.tn',
    phone: '+21622123456',
    passwordHash: 'hash',
    ...extra,
  };
}

describe('POST /api/chat: the providers of the category', () => {
  const FOUR = [
    found('p1', 4.9, { distanceKm: 1.2 }),
    found('p2', 4.7, { distanceKm: 2.5 }),
    found('p3', 4.5, { distanceKm: 3.1 }),
    found('p4', 4.1, { distanceKm: 4 }),
  ];

  it('suggest_providers: answers the top 3, with these fields only', async () => {
    search.searchProviders.mockResolvedValue({ items: FOUR });

    const body = await (await send({ message: '3andi fuite fel robinet' })).json();

    expect(body.providers).toEqual([
      {
        id: 'p1',
        name: 'Provider p1',
        rating: 4.9,
        reviewCount: 10,
        distanceKm: 1.2,
        priceMin: 40,
        reasons: [],
        freeAt: null,
      },
      {
        id: 'p2',
        name: 'Provider p2',
        rating: 4.7,
        reviewCount: 10,
        distanceKm: 2.5,
        priceMin: 40,
        reasons: [],
        freeAt: null,
      },
      {
        id: 'p3',
        name: 'Provider p3',
        rating: 4.5,
        reviewCount: 10,
        distanceKm: 3.1,
        priceMin: 40,
        reasons: [],
        freeAt: null,
      },
    ]);
    const text = JSON.stringify(body);
    for (const secret of ['leak@', '+216', 'passwordHash', 'secret bio']) {
      expect(text).not.toContain(secret);
    }
  });

  it('searches the category of the reply, and sends lat and lng to the search when the client has them', async () => {
    await send({ message: 'fuite', lat: 36.75, lng: 10.22 });

    expect(search.searchProviders).toHaveBeenCalledTimes(1);
    expect(search.searchProviders).toHaveBeenCalledWith({
      category: 'plumbing',
      sort: 'best',
      lat: 36.75,
      lng: 10.22,
    });
  });

  it('searches without a position when the client sent none (distanceKm is then null)', async () => {
    search.searchProviders.mockResolvedValue({ items: [found('p1', 4.9)] });

    const body = await (await send({ message: 'fuite' })).json();

    expect(search.searchProviders).toHaveBeenCalledWith({ category: 'plumbing', sort: 'best' });
    expect(body.providers[0].distanceKm).toBeNull();
  });

  it('does not add a status filter of its own: it passes the category and the position, nothing else', async () => {
    await send({ message: 'fuite', lat: 36.75, lng: 10.22 });

    expect(Object.keys(search.searchProviders.mock.calls[0][0]).sort()).toEqual([
      'category',
      'lat',
      'lng',
      'sort',
    ]);
  });

  it('gives an empty list when the search finds nothing, and answers 200 with the no-provider text', async () => {
    search.searchProviders.mockResolvedValue({ items: [] });

    const response = await send({ message: 'fuite' });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.providers).toEqual([]);
    expect(body.action).toBe('answer');
    expect(body.reply).toBe(NO_PROVIDER_REPLY.derjaLatin);
  });

  it.each(['ask_more', 'answer'] as const)(
    'action %s: no providers, and no search',
    async (action) => {
      const reply =
        action === 'ask_more'
          ? { ...GOOD, action, category: null }
          : action === 'answer'
            ? { ...GOOD, action, category: null }
            : { ...GOOD, action };
      sdk.generateContent.mockResolvedValue({ text: JSON.stringify(reply) });
      search.searchProviders.mockResolvedValue({ items: FOUR });

      const body = await (await send({ message: 'bonjour' })).json();

      expect(body.providers).toEqual([]);
      expect(search.searchProviders).not.toHaveBeenCalled();
    },
  );

  it('a search error: the reply is still 200, with providers [] and the no-provider text, and the message is not logged', async () => {
    search.searchProviders.mockRejectedValue(new Error('db down for 3andi fuite'));

    const response = await send({ message: '3andi fuite fel robinet' });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.reply).toBe(NO_PROVIDER_REPLY.derjaLatin);
    expect(body.providers).toEqual([]);
    expect(JSON.stringify(errorLog.mock.calls)).not.toContain('3andi');
    expect(JSON.stringify(errorLog.mock.calls)).toContain('search of providers failed');
  });

  it('does not store or send the position (it is only used for the search)', async () => {
    await send({ message: 'fuite', lat: 36.75, lng: 10.22 });

    expect(JSON.stringify(sdk.generateContent.mock.calls)).not.toContain('36.75');
    expect(JSON.stringify(db.messages)).not.toContain('36.75');
  });
});

describe('POST /api/chat: open_booking', () => {
  const FOUR = [found('p1', 4.9, { distanceKm: 1.2 }), found('p2', 4.7, { distanceKm: 2.5 })];
  const books = (extra: Record<string, unknown> = {}) =>
    sdk.generateContent.mockResolvedValue({
      text: JSON.stringify({
        ...GOOD,
        action: 'open_booking',
        summary: "Fuite sous l'évier",
        ...extra,
      }),
    });

  it('gives the id of the best provider of the category, and the category and the summary', async () => {
    books();
    search.searchProviders.mockResolvedValue({ items: FOUR });

    const body = await (await send({ message: 'je veux réserver un plombier' })).json();

    expect(body.action).toBe('open_booking');
    expect(body.providerId).toBe(FOUR[0].id);
    expect(body.category).toBe(GOOD.category);
    expect(body.summary).toBe("Fuite sous l'évier");
    // The cards are only for suggest_providers.
    expect(body.providers).toEqual([]);
  });

  it('searches the category of the reply, with the position when the client sent one', async () => {
    books();
    await send({ message: 'réserver', lat: 36.75, lng: 10.2 });

    expect(search.searchProviders).toHaveBeenCalledWith({
      category: GOOD.category,
      sort: 'best',
      lat: 36.75,
      lng: 10.2,
    });
  });

  it('becomes a plain answer with the no-provider text when nobody is found', async () => {
    books();
    search.searchProviders.mockResolvedValue({ items: [] });

    const body = await (await send({ message: 'je veux réserver un plombier' })).json();

    expect(body.action).toBe('answer');
    expect(body.providerId).toBeNull();
    expect(body.summary).toBeNull();
  });

  it.each(['suggest_providers', 'ask_more', 'answer', 'offer_save_need'] as const)(
    'has no providerId with the action %s',
    async (action) => {
      const reply =
        action === 'suggest_providers'
          ? { ...GOOD, action }
          : action === 'offer_save_need'
            ? { ...GOOD, action, category: null, need: 'jardinier' }
            : { ...GOOD, action, category: null };
      sdk.generateContent.mockResolvedValue({ text: JSON.stringify(reply) });
      search.searchProviders.mockResolvedValue({ items: FOUR });

      const body = await (await send({ message: 'jardinier' })).json();

      expect(body.providerId).toBeNull();
    },
  );
});

describe('POST /api/chat: no provider found', () => {
  const asks = (reply: Record<string, unknown>) =>
    sdk.generateContent.mockResolvedValue({ text: JSON.stringify({ ...GOOD, ...reply }) });

  it.each([
    [
      'derja in Latin letters',
      { language: 'derja', reply: 'Hethom plombiers 9rab lik.' },
      'derjaLatin',
    ],
    [
      'derja in Arabic letters',
      { language: 'derja', reply: 'هاو الصنايعية القراب ليك، اختار واحد.' },
      'derjaArabic',
    ],
    ['standard Arabic', { language: 'ar', reply: 'هؤلاء السباكون القريبون منك.' }, 'derjaArabic'],
    ['French', { language: 'fr', reply: 'Voici les plombiers près de vous.' }, 'fr'],
    ['English', { language: 'en', reply: 'Here are the plumbers near you.' }, 'en'],
  ] as const)('says that nothing was found in %s', async (_name, model, text) => {
    search.searchProviders.mockResolvedValue({ items: [] });
    asks(model);
    // The client writes in the letters of the reply, or the route would ask the model again.
    const message = /[؀-ۿ]/.test(model.reply) ? 'عندي تسرب في الكوجينة' : 'fuite';

    const body = await (await send({ message })).json();

    expect(body.reply).toBe(NO_PROVIDER_REPLY[text]);
    expect(body.action).toBe('answer');
    expect(body.providers).toEqual([]);
  });

  it('never keeps a "here are the providers" reply when the list is empty', async () => {
    search.searchProviders.mockResolvedValue({ items: [] });

    const body = await (await send({ message: 'fuite' })).json();

    expect(body.reply).not.toContain('Hethom');
    expect(body.reply).not.toContain('plombiers');
  });

  it('drops the summary and the chips, and keeps the category and the urgency', async () => {
    search.searchProviders.mockResolvedValue({ items: [] });
    asks({ summary: 'Sabbela fl koujina', urgency: 'urgent' });

    const body = await (await send({ message: 'fuite' })).json();

    expect(body.summary).toBeNull();
    expect(body.quickReplies).toEqual([]);
    expect(body.category).toBe('plumbing');
    expect(body.urgency).toBe('urgent');
  });

  it('stores the text that was sent to the client, not the one of the model', async () => {
    search.searchProviders.mockResolvedValue({ items: [] });

    const body = await (await send({ message: 'fuite' })).json();

    expect(stored(body.conversationId)).toEqual([
      { role: 'USER', content: 'fuite' },
      { role: 'ASSISTANT', content: NO_PROVIDER_REPLY.derjaLatin },
    ]);
  });

  it('keeps the reply and the providers when the search finds some', async () => {
    const body = await (await send({ message: 'fuite' })).json();

    expect(body.reply).toBe(GOOD.reply);
    expect(body.action).toBe('suggest_providers');
    expect(body.providers).toEqual([SUGGESTED_BY_DEFAULT]);
  });

  it.each(['ask_more', 'answer'] as const)(
    'does not touch the reply of a %s (no search, no providers expected)',
    async (action) => {
      search.searchProviders.mockResolvedValue({ items: [] });
      asks({ action, category: null, reply: 'Chnowa l mochkla bedhabt ?' });

      const body = await (await send({ message: 'bonjour' })).json();

      expect(body.reply).toBe('Chnowa l mochkla bedhabt ?');
      expect(body.action).toBe(action);
      expect(search.searchProviders).not.toHaveBeenCalled();
    },
  );
});

describe('POST /api/chat: the answer', () => {
  it('answers 200 with the conversation, the reply, the category, the urgency, the action and the language', async () => {
    const response = await send({ message: '3andi fuite fel robinet' });

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('content-type')).toMatch(/application\/json/);
    expect(await response.json()).toEqual(ANSWER);
  });

  it('gives exactly these twelve fields, nothing of the model that is not in the contract', async () => {
    sdk.generateContent.mockResolvedValue({ text: JSON.stringify({ ...GOOD, secret: 'x' }) });

    const body = await (await send({ message: 'bonjour' })).json();

    expect(Object.keys(body).sort()).toEqual([
      'action',
      'category',
      'conversationId',
      'language',
      'messageId',
      'need',
      'providerId',
      'providers',
      'quickReplies',
      'reply',
      'summary',
      'urgency',
      'whenChips',
    ]);
  });

  it('never sends or stores the private diagnosis of the model', async () => {
    const diagnosis = 'PRIVATE NOTE: blocked drain, no advice';
    sdk.generateContent.mockResolvedValue({ text: JSON.stringify({ diagnosis, ...GOOD }) });

    const response = await send({ message: 'bonjour' });
    const text = await response.text();
    const body = JSON.parse(text);

    expect(text).not.toContain('PRIVATE NOTE');
    expect(body).not.toHaveProperty('diagnosis');
    expect(JSON.stringify(stored(body.conversationId))).not.toContain('PRIVATE NOTE');
  });

  it.each([
    ['client-1', 'CLIENT'],
    ['provider-1', 'PROVIDER'],
    ['admin-1', 'ADMIN'],
  ])('is open to %s (any logged in user)', async (userId, role) => {
    expect((await send({ message: 'bonjour' }, userId, role)).status).toBe(200);
  });

  it('sends the system prompt and the message to the model, and no history, to a new conversation', async () => {
    await send({ message: '  3andi fuite fel robinet  ' });

    expect(sdk.generateContent.mock.calls[0][0].config.systemInstruction).toBe(SYSTEM_PROMPT);
    expect(sent()).toEqual([{ role: 'user', text: '3andi fuite fel robinet' }]);
  });

  it('accepts lat and lng', async () => {
    const response = await send({ message: 'bonjour', lat: 36.8, lng: 10.18 });

    expect(response.status).toBe(200);
  });
});

describe('POST /api/chat: a new conversation', () => {
  it('creates a conversation for the logged in user and answers with its id', async () => {
    const response = await send({ message: 'bonjour' }, 'provider-1', 'PROVIDER');
    const { conversationId } = await response.json();

    expect(db.conversations).toEqual([{ id: conversationId, userId: 'provider-1' }]);
  });

  it('saves the message of the user and the reply of the assistant, in this order', async () => {
    const { conversationId } = await (await send({ message: '3andi fuite fel robinet' })).json();

    expect(stored(conversationId)).toEqual([
      { role: 'USER', content: '3andi fuite fel robinet' },
      { role: 'ASSISTANT', content: GOOD.reply },
    ]);
  });

  it('creates one conversation per request that has no conversationId', async () => {
    await send({ message: 'un' });
    await send({ message: 'deux' });

    expect(db.conversations).toHaveLength(2);
    expect(db.conversations.map((conversation) => conversation.id)).toEqual(['conv-1', 'conv-2']);
  });

  it('stores the trimmed and MASKED text, never the original', async () => {
    const original =
      '  Appelez-moi au 22 123 456 ou écrivez à amine@proxiservice.tn, fuite fel robinet ';
    const { conversationId } = await (await send({ message: original })).json();

    expect(stored(conversationId)[0]).toEqual({
      role: 'USER',
      content: 'Appelez-moi au [phone] ou écrivez à [email], fuite fel robinet',
    });
    expect(JSON.stringify(db.messages)).not.toMatch(/22 123 456|amine@/);
  });

  it('does not store the position of the user', async () => {
    await send({ message: 'bonjour', lat: 36.8123, lng: 10.1987 });

    expect(JSON.stringify([db.conversations, db.messages])).not.toMatch(/36\.8123|10\.1987/);
  });

  it('stores the reply as the model gave it (validated and trimmed)', async () => {
    sdk.generateContent.mockResolvedValue({
      text: JSON.stringify({ ...GOOD, reply: '  Salut  ' }),
    });

    const { conversationId, reply } = await (await send({ message: 'bonjour' })).json();

    expect(reply).toBe('Salut');
    expect(stored(conversationId)[1].content).toBe('Salut');
  });
});

describe('POST /api/chat: continuing a conversation', () => {
  it('adds the new messages to the same conversation and answers with the same id', async () => {
    const first = await (await send({ message: 'premier message' })).json();
    const second = await (
      await send({ message: 'deuxième message', conversationId: first.conversationId })
    ).json();

    expect(second.conversationId).toBe(first.conversationId);
    expect(db.conversations).toHaveLength(1);
    expect(stored(first.conversationId)).toEqual([
      { role: 'USER', content: 'premier message' },
      { role: 'ASSISTANT', content: GOOD.reply },
      { role: 'USER', content: 'deuxième message' },
      { role: 'ASSISTANT', content: GOOD.reply },
    ]);
  });

  it('sends the earlier messages to the model, in order, then the new one', async () => {
    const first = await (await send({ message: 'premier message' })).json();
    await send({ message: 'deuxième message', conversationId: first.conversationId });

    expect(sent(1)).toEqual([
      { role: 'user', text: 'premier message' },
      { role: 'model', text: GOOD.reply },
      { role: 'user', text: 'deuxième message' },
    ]);
  });

  it('sends the history that was stored (masked), not the original text', async () => {
    const first = await (await send({ message: 'mon numéro 22 123 456' })).json();
    await send({ message: 'et voilà', conversationId: first.conversationId });

    expect(sentTexts(1)).toEqual(['mon numéro [phone]', GOOD.reply, 'et voilà']);
  });

  it('sends the LAST 10 messages and the new one when the conversation is longer', async () => {
    seedConversation('conv-seed', 'client-1', 14);

    await send({ message: 'nouveau', conversationId: 'conv-seed' });

    expect(sentTexts()).toEqual([
      'm05',
      'm06',
      'm07',
      'm08',
      'm09',
      'm10',
      'm11',
      'm12',
      'm13',
      'm14',
      'nouveau',
    ]);
    expect(sent().map((message) => message.role)).toEqual([
      'user',
      'model',
      'user',
      'model',
      'user',
      'model',
      'user',
      'model',
      'user',
      'model',
      'user',
    ]);
  });

  it('reads at most 10 messages from the database, not the whole conversation', async () => {
    seedConversation('conv-seed', 'client-1', 14);

    await send({ message: 'nouveau', conversationId: 'conv-seed' });

    expect(prismaMock.chatMessage.findMany).toHaveBeenCalledTimes(1);
    expect(prismaMock.chatMessage.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ take: 10, where: { conversationId: 'conv-seed' } }),
    );
  });

  it('stores the MASKED text of a message that continues a conversation', async () => {
    seedConversation('conv-seed', 'client-1', 2);

    await send({
      message: 'rappelez-moi au 98 765 432 ou sur amine@proxiservice.tn',
      conversationId: 'conv-seed',
    });

    expect(stored('conv-seed')[2]).toEqual({
      role: 'USER',
      content: 'rappelez-moi au [phone] ou sur [email]',
    });
    expect(JSON.stringify(db.messages)).not.toMatch(/98 765 432|amine@/);
  });

  it('sends all 10 messages of a conversation that has exactly 10', async () => {
    seedConversation('conv-seed', 'client-1', 10);

    await send({ message: 'nouveau', conversationId: 'conv-seed' });

    expect(sentTexts()).toHaveLength(11);
    expect(sentTexts()[0]).toBe('m01');
    expect(sentTexts()[10]).toBe('nouveau');
  });

  it('sends all the messages of a short conversation', async () => {
    seedConversation('conv-seed', 'client-1', 3);

    await send({ message: 'nouveau', conversationId: 'conv-seed' });

    expect(sentTexts()).toEqual(['m01', 'm02', 'm03', 'nouveau']);
  });

  it('keeps the order when two messages have the same date (the id breaks the tie)', async () => {
    db.conversations.push({ id: 'conv-seed', userId: 'client-1' });
    db.add('conv-seed', 'USER', 'a');
    db.add('conv-seed', 'ASSISTANT', 'b');
    db.add('conv-seed', 'USER', 'c');
    for (const message of db.messages) message.createdAt = new Date('2026-12-05T10:00:00Z');

    await send({ message: 'd', conversationId: 'conv-seed' });

    expect(sentTexts()).toEqual(['a', 'b', 'c', 'd']);
  });

  it('does not send the new message twice, and saves it once', async () => {
    seedConversation('conv-seed', 'client-1', 2);

    await send({ message: 'nouveau', conversationId: 'conv-seed' });

    expect(sentTexts().filter((text) => text === 'nouveau')).toHaveLength(1);
    expect(stored('conv-seed').filter((message) => message.content === 'nouveau')).toHaveLength(1);
  });

  it('only reads the messages of that conversation', async () => {
    seedConversation('conv-seed', 'client-1', 2);
    seedConversation('conv-other', 'client-1', 4);

    await send({ message: 'nouveau', conversationId: 'conv-seed' });

    expect(sentTexts()).toEqual(['m01', 'm02', 'nouveau']);
  });

  it('trims the conversationId', async () => {
    seedConversation('conv-seed', 'client-1', 2);

    const response = await send({ message: 'nouveau', conversationId: '  conv-seed ' });

    expect(response.status).toBe(200);
    expect((await response.json()).conversationId).toBe('conv-seed');
  });

  it('does not send the user, the position or the id of the conversation to the model', async () => {
    seedConversation('conv-seed', 'client-1', 2);

    await send({ message: 'bonjour', lat: 36.8123, lng: 10.1987, conversationId: 'conv-seed' });

    const request = JSON.stringify(sdk.generateContent.mock.calls[0][0]);
    expect(request).not.toMatch(/36\.8123|10\.1987|conv-seed|client-1|proxiservice\.tn/);
  });
});

describe('POST /api/chat: a conversation that is not yours is 404', () => {
  const NOT_FOUND = { error: { code: 'NOT_FOUND', message: 'Conversation not found.' } };

  it('answers 404 for the conversation of somebody else, and saves and sends nothing', async () => {
    seedConversation('conv-of-provider', 'provider-1', 4);
    const before = JSON.stringify(db.messages);

    const response = await send({ message: 'bonjour', conversationId: 'conv-of-provider' });

    expect(response.status).toBe(404);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual(NOT_FOUND);
    expect(sdk.generateContent).not.toHaveBeenCalled();
    expect(JSON.stringify(db.messages)).toBe(before);
    expect(prismaMock.chatMessage.findMany).not.toHaveBeenCalled();
    expect(prismaMock.chatMessage.create).not.toHaveBeenCalled();
  });

  it('answers the SAME 404 for a conversation that does not exist', async () => {
    seedConversation('conv-of-provider', 'provider-1', 4);

    const others = await send({ message: 'bonjour', conversationId: 'conv-of-provider' });
    const missing = await send({ message: 'bonjour', conversationId: 'does-not-exist' });

    expect(missing.status).toBe(others.status);
    expect(await missing.text()).toBe(await others.text());
    expect([...missing.headers].sort()).toEqual([...others.headers].sort());
  });

  it('answers 404 for a conversation that belongs to nobody', async () => {
    seedConversation('conv-guest', null, 2);

    expect((await send({ message: 'bonjour', conversationId: 'conv-guest' })).status).toBe(404);
    expect(sdk.generateContent).not.toHaveBeenCalled();
  });

  it('is the same for an admin: an admin does not read the conversations of others', async () => {
    seedConversation('conv-of-client', 'client-1', 2);

    const response = await send(
      { message: 'bonjour', conversationId: 'conv-of-client' },
      'admin-1',
      'ADMIN',
    );

    expect(response.status).toBe(404);
    expect(sdk.generateContent).not.toHaveBeenCalled();
  });

  it('asks the database for the conversation of THIS user only', async () => {
    seedConversation('conv-seed', 'client-1', 2);

    await send({ message: 'bonjour', conversationId: 'conv-seed' });

    expect(prismaMock.chatConversation.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'conv-seed', userId: 'client-1' } }),
    );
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

  it('keeps the dates of the message', async () => {
    await send({ message: 'le 05-12-2026 à 10:30, tel 22 123 456' });

    expect(sentTexts()).toEqual(['le 05-12-2026 à 10:30, tel [phone]']);
  });
});

describe('POST /api/chat: who may call it', () => {
  it.each([
    ['no token', null],
    ['a deleted user', 'deleted-user'],
  ])('answers 401 to %s, and does not call the model or the database', async (_name, userId) => {
    const response = await send({ message: 'bonjour' }, userId);

    expect(response.status).toBe(401);
    expect(response.headers.get('www-authenticate')).toBe('Bearer');
    expect((await response.json()).error.code).toBe('UNAUTHENTICATED');
    expect(sdk.generateContent).not.toHaveBeenCalled();
    expect(db.conversations).toEqual([]);
    expect(db.messages).toEqual([]);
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
    [
      'an empty conversationId',
      { message: 'bonjour', conversationId: '' },
      { conversationId: 'Must not be empty' },
    ],
  ])(
    'answers 400 for %s, and saves nothing and does not call the model',
    async (_name, body, fields) => {
      const response = await send(body);

      expect(response.status).toBe(400);
      expect(response.headers.get('cache-control')).toBe('no-store');
      const json = await response.json();
      expect(json.error.code).toBe('VALIDATION_ERROR');
      expect(json.error.fields).toEqual(fields);
      expect(sdk.generateContent).not.toHaveBeenCalled();
      expect(db.conversations).toEqual([]);
      expect(db.messages).toEqual([]);
    },
  );
});

describe('POST /api/chat: when no model can answer, the keyword fallback does', () => {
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
  ])('answers 200, never 503, when %s (and Groq is down)', async (_name, setUp) => {
    setUp();

    const response = await send({ message: 'bonjour' });

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual({
      conversationId: 'conv-1',
      reply: expect.any(String),
      category: null,
      urgency: 'normal',
      action: 'ask_more',
      language: 'fr',
      quickReplies: ['Plomberie', 'Électricité', 'Climatisation', 'Serrurerie'],
      summary: null,
      providers: [],
      need: null,
      whenChips: null,
      providerId: null,
      messageId: expect.any(String),
    });
  });

  it('saves the message of the user and the fixed reply, in a new conversation', async () => {
    sdk.generateContent.mockRejectedValue(new TypeError('fetch failed'));

    const response = await send({ message: '3andi fuite fel robinet' });
    const body = await response.json();

    expect(db.conversations).toHaveLength(1);
    expect(stored('conv-1')).toEqual([
      { role: 'USER', content: '3andi fuite fel robinet' },
      { role: 'ASSISTANT', content: body.reply },
    ]);
  });

  it('saves both messages in an existing conversation', async () => {
    seedConversation('conv-seed', 'client-1', 2);
    sdk.generateContent.mockRejectedValue(new TypeError('fetch failed'));

    const response = await send({ message: 'nouveau', conversationId: 'conv-seed' });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.conversationId).toBe('conv-seed');
    expect(stored('conv-seed')).toEqual([
      { role: 'USER', content: 'm01' },
      { role: 'ASSISTANT', content: 'm02' },
      { role: 'USER', content: 'nouveau' },
      { role: 'ASSISTANT', content: body.reply },
    ]);
  });

  it('saves the MASKED message when the model fails', async () => {
    sdk.generateContent.mockRejectedValue(new TypeError('fetch failed'));

    await send({ message: 'tel 22 123 456' });

    expect(stored('conv-1')[0]).toEqual({ role: 'USER', content: 'tel [phone]' });
  });

  it('says nothing about the key, the model or the message in the answer', async () => {
    sdk.generateContent.mockRejectedValue(Object.assign(new Error(`key ${KEY}`), { status: 401 }));

    const text = await (await send({ message: 'fuite secrete 22 123 456' })).text();

    expect(text).not.toContain(KEY);
    expect(text).not.toContain(MODEL);
    expect(text).not.toContain('secrete');
    expect(text).not.toContain('22 123 456');
  });

  it('logs which provider failed, then that the fallback answered, and never the message, a key or a model', async () => {
    sdk.generateContent.mockRejectedValue(Object.assign(new Error(`key ${KEY}`), { status: 429 }));
    groq.fetch.mockRejectedValue(new TypeError(`fetch failed for ${GROQ_KEY}`));

    await send({ message: 'fuite secrete 22 123 456 amine@proxiservice.tn' });

    expect(errorLog).toHaveBeenCalledTimes(2);
    expect(errorLog.mock.calls[0][1]).toEqual({
      provider: 'gemini',
      kind: 'request_failed',
      status: 429,
    });
    expect(errorLog.mock.calls[1][1]).toEqual({ provider: 'groq', kind: 'request_failed' });
    expect(infoLog.mock.calls.map((call: unknown[]) => call[1])).toEqual([
      { provider: 'fallback' },
    ]);
    const logged = JSON.stringify([...errorLog.mock.calls, ...infoLog.mock.calls]);
    for (const secret of [KEY, MODEL, GROQ_KEY, GROQ_MODEL]) expect(logged).not.toContain(secret);
    expect(logged).not.toMatch(/fuite|secrete|22 123 456|amine@/);
  });

  it('does not log an error when everything works', async () => {
    await send({ message: 'bonjour' });

    expect(errorLog).not.toHaveBeenCalled();
  });
});

// The reply of Groq: a chat completion whose message is the JSON of `value`.
const groqAnswer = (value: unknown) =>
  new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(value) } }] }));

const GROQ_GOOD = {
  reply: 'Mafhoum, mochkla fel robinet. Hethom plombiers 9rab lik, ekhtar wa7ed.',
  category: 'plumbing',
  urgency: 'normal',
  action: 'suggest_providers',
  language: 'derja',
  safety: 'ok',
};

describe('POST /api/chat: Gemini first, Groq as the backup', () => {
  it('uses Gemini when it answers, and never calls Groq', async () => {
    const response = await send({ message: 'bonjour' });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(ANSWER);
    expect(groq.fetch).not.toHaveBeenCalled();
    expect(infoLog).toHaveBeenCalledTimes(1);
    expect(infoLog.mock.calls[0][1]).toEqual({ provider: 'gemini' });
  });

  it('asks Groq when Gemini fails, and answers 200 with the answer of Groq', async () => {
    sdk.generateContent.mockRejectedValue(Object.assign(new Error('quota'), { status: 429 }));
    groq.fetch.mockResolvedValue(groqAnswer(GROQ_GOOD));

    const response = await send({ message: '3andi fuite fel robinet' });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ...forTheApp(GROQ_GOOD), conversationId: 'conv-1' });
    expect(sdk.generateContent).toHaveBeenCalledTimes(1);
    expect(groq.fetch).toHaveBeenCalledTimes(1);
  });

  it('saves the reply of Groq like the reply of Gemini', async () => {
    sdk.generateContent.mockRejectedValue(new TypeError('fetch failed'));
    groq.fetch.mockResolvedValue(groqAnswer(GROQ_GOOD));

    await send({ message: '3andi fuite fel robinet' });

    expect(stored('conv-1')).toEqual([
      { role: 'USER', content: '3andi fuite fel robinet' },
      { role: 'ASSISTANT', content: GROQ_GOOD.reply },
    ]);
  });

  it('logs that Gemini failed and that Groq answered', async () => {
    sdk.generateContent.mockRejectedValue(Object.assign(new Error('quota'), { status: 429 }));
    groq.fetch.mockResolvedValue(groqAnswer(GROQ_GOOD));

    await send({ message: 'bonjour' });

    expect(errorLog).toHaveBeenCalledTimes(1);
    expect(errorLog.mock.calls[0][1]).toEqual({
      provider: 'gemini',
      kind: 'request_failed',
      status: 429,
    });
    expect(infoLog).toHaveBeenCalledTimes(1);
    expect(infoLog.mock.calls[0][1]).toEqual({ provider: 'groq' });
  });

  it.each([
    ['Gemini is unreachable', () => sdk.generateContent.mockRejectedValue(new TypeError('x'))],
    [
      'Gemini answers with garbage twice',
      () => sdk.generateContent.mockResolvedValue({ text: 'blah' }),
    ],
    [
      'Gemini answers with a category that does not exist',
      () =>
        sdk.generateContent.mockResolvedValue({
          text: JSON.stringify({ ...GOOD, category: 'gardening' }),
        }),
    ],
    ['Gemini refuses', () => sdk.generateContent.mockRejectedValue({ status: 403 })],
  ])('asks Groq when %s', async (_name, setUp) => {
    setUp();
    groq.fetch.mockResolvedValue(groqAnswer(GROQ_GOOD));

    const response = await send({ message: 'bonjour' });

    expect(response.status).toBe(200);
    expect((await response.json()).reply).toBe(GROQ_GOOD.reply);
  });

  it('asks Groq when the key of Gemini is missing, without calling Gemini', async () => {
    vi.stubEnv('LLM_API_KEY', '');
    groq.fetch.mockResolvedValue(groqAnswer(GROQ_GOOD));

    const response = await send({ message: 'bonjour' });

    expect(response.status).toBe(200);
    expect(sdk.generateContent).not.toHaveBeenCalled();
    expect(groq.fetch).toHaveBeenCalledTimes(1);
    expect(errorLog.mock.calls[0][1]).toEqual({ provider: 'gemini', kind: 'not_configured' });
  });

  it('answers 200 with the keyword fallback when Gemini and Groq both fail, and saves both messages', async () => {
    sdk.generateContent.mockRejectedValue(Object.assign(new Error('quota'), { status: 429 }));
    groq.fetch.mockImplementation(async () => new Response('{}', { status: 500 }));

    const response = await send({ message: '3andi fuite fel robinet' });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(body).toEqual({
      conversationId: 'conv-1',
      reply: expect.any(String),
      category: 'plumbing',
      urgency: 'normal',
      action: 'suggest_providers',
      language: 'derja',
      quickReplies: [],
      summary: null,
      providers: [SUGGESTED_BY_DEFAULT],
      need: null,
      whenChips: {
        question: 'Waktech ?',
        options: [
          { id: 'now', label: 'Tawa' },
          { id: 'today', label: 'Lyoum' },
          { id: 'tomorrow', label: 'Ghodwa' },
          { id: 'flexible', label: 'Nkhayar nhar' },
        ],
      },
      providerId: null,
      messageId: expect.any(String),
    });
    expect(stored('conv-1')).toEqual([
      { role: 'USER', content: '3andi fuite fel robinet' },
      { role: 'ASSISTANT', content: body.reply },
    ]);
    expect(errorLog.mock.calls.map((call: unknown[]) => call[1])).toEqual([
      { provider: 'gemini', kind: 'request_failed', status: 429 },
      { provider: 'groq', kind: 'request_failed', status: 500 },
    ]);
    expect(infoLog).toHaveBeenCalledTimes(1);
    expect(infoLog.mock.calls[0][1]).toEqual({ provider: 'fallback' });
  });

  it('keeps the trade of the previous message of the client when no model answers', async () => {
    sdk.generateContent.mockRejectedValue(new TypeError('fetch failed'));
    groq.fetch.mockImplementation(async () => new Response('{}', { status: 500 }));

    const first = await (await send({ message: '3andi mochkla fl sabbela' })).json();
    const second = await (
      await send({ message: 'Fl koujina', conversationId: first.conversationId })
    ).json();

    expect(second).toMatchObject({
      category: 'plumbing',
      action: 'suggest_providers',
      language: 'derja',
    });
    expect(second.reply).toMatch(/^Fhemtek, 3andek mochkla fl sabbela\./);
  });

  it('answers a danger first when no model can answer: urgent, no category, 198', async () => {
    sdk.generateContent.mockRejectedValue(new TypeError('fetch failed'));

    const response = await send({ message: 'ri7et gaz fel cuisine' });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toMatchObject({ category: null, urgency: 'urgent', action: 'answer' });
    expect(body.reply).toContain('198');
    expect(flagsOf('conv-1').every((message) => message.flag === null)).toBe(true);
  });

  it('asks more when no model answers and no category is found', async () => {
    sdk.generateContent.mockRejectedValue(new TypeError('fetch failed'));

    const response = await send({ message: 'bonjour' });

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ category: null, action: 'ask_more' });
  });

  it('uses the fallback when Gemini fails and Groq answers with garbage twice', async () => {
    sdk.generateContent.mockRejectedValue(new TypeError('fetch failed'));
    groq.fetch.mockImplementation(async () => groqAnswer({ ...GROQ_GOOD, category: 'gardening' }));

    const response = await send({ message: 'bonjour' });

    expect(response.status).toBe(200);
    expect(groq.fetch).toHaveBeenCalledTimes(2);
    expect(errorLog.mock.calls[1][1]).toEqual({ provider: 'groq', kind: 'invalid_reply' });
    expect(infoLog.mock.calls[0][1]).toEqual({ provider: 'fallback' });
  });

  it.each([
    ['GROQ_API_KEY', ''],
    ['GROQ_MODEL', ''],
  ])(
    'skips Groq when %s is empty: no request is made, and the fallback answers',
    async (name, value) => {
      vi.stubEnv(name, value);
      sdk.generateContent.mockRejectedValue(new TypeError('fetch failed'));

      const response = await send({ message: 'bonjour' });

      expect(response.status).toBe(200);
      expect(groq.fetch).not.toHaveBeenCalled();
      expect(errorLog.mock.calls[1][1]).toEqual({ provider: 'groq', kind: 'not_configured' });
      expect(infoLog.mock.calls[0][1]).toEqual({ provider: 'fallback' });
    },
  );

  it('answers with the fallback when neither provider is set up, and calls nobody', async () => {
    vi.stubEnv('LLM_API_KEY', '');
    vi.stubEnv('GROQ_API_KEY', '');

    const response = await send({ message: 'bonjour' });

    expect(response.status).toBe(200);
    expect(sdk.generateContent).not.toHaveBeenCalled();
    expect(groq.fetch).not.toHaveBeenCalled();
  });

  it('sends Groq the same masked text and the same history as Gemini, nothing more', async () => {
    seedConversation('conv-seed', 'client-1', 2);
    sdk.generateContent.mockRejectedValue(new TypeError('fetch failed'));
    groq.fetch.mockResolvedValue(groqAnswer(GROQ_GOOD));

    await send({
      message: 'rappelez le 22 123 456',
      conversationId: 'conv-seed',
      lat: 36.8,
      lng: 10.1,
    });

    const [, init] = groq.fetch.mock.calls[0] as [string, RequestInit];
    const body = JSON.parse(String(init.body));
    expect(body.messages.slice(1)).toEqual([
      { role: 'user', content: 'm01' },
      { role: 'assistant', content: 'm02' },
      { role: 'user', content: 'rappelez le [phone]' },
    ]);
    const everything = String(init.body);
    expect(everything).not.toContain('22 123 456');
    expect(everything).not.toMatch(/client-1|conv-seed|36\.8|10\.1/);
  });

  it('never puts a key, a model or the message in the answer or in the logs when Groq answers', async () => {
    sdk.generateContent.mockRejectedValue(Object.assign(new Error(`key ${KEY}`), { status: 401 }));
    groq.fetch.mockResolvedValue(groqAnswer(GROQ_GOOD));

    const response = await send({ message: 'fuite secrete 22 123 456' });
    const everything = JSON.stringify([
      await response.text(),
      errorLog.mock.calls,
      infoLog.mock.calls,
    ]);

    for (const secret of [KEY, MODEL, GROQ_KEY, GROQ_MODEL])
      expect(everything).not.toContain(secret);
    expect(everything).not.toMatch(/fuite|secrete|22 123 456/);
  });
});

// What the model says about the message of the client (docs/chatbot.md, "Safety").
const refusal = (safety: string) => ({
  reply: 'Je peux seulement aider pour les services à domicile.',
  category: null,
  urgency: 'low',
  action: 'answer',
  language: 'fr',
  safety,
});

const flagsOf = (conversationId: string) =>
  db.messages
    .filter((message) => message.conversationId === conversationId)
    .map(({ role, content, flag }) => ({ role, content, flag }));

describe('POST /api/chat: the safety of the message', () => {
  it('does not flag a message that is ok', async () => {
    await send({ message: 'bonjour' });

    expect(prismaMock.chatMessage.update).not.toHaveBeenCalled();
    expect(db.messages.every((message) => message.flag === null)).toBe(true);
  });

  it.each([
    ['off_topic', 'OFF_TOPIC'],
    ['abusive', 'ABUSIVE'],
    ['harmful', 'HARMFUL'],
  ])(
    'flags the message of the client as %s (stored as %s), and not the reply',
    async (safety, flag) => {
      sdk.generateContent.mockResolvedValue({ text: JSON.stringify(refusal(safety)) });

      const response = await send({ message: 'un message' });

      expect(response.status).toBe(200);
      expect(flagsOf('conv-1')).toEqual([
        { role: 'USER', content: 'un message', flag },
        { role: 'ASSISTANT', content: refusal(safety).reply, flag: null },
      ]);
      expect(prismaMock.chatMessage.update).toHaveBeenCalledTimes(1);
    },
  );

  it('does not give safety to the app: the answer keeps its twelve fields', async () => {
    sdk.generateContent.mockResolvedValue({ text: JSON.stringify(refusal('abusive')) });

    const body = await (await send({ message: 'un message' })).json();

    expect(Object.keys(body).sort()).toEqual(
      [
        'action',
        'category',
        'conversationId',
        'language',
        'messageId',
        'providers',
        'need',
        'providerId',
        'quickReplies',
        'reply',
        'summary',
        'urgency',
        'whenChips',
      ].sort(),
    );
    expect(JSON.stringify(body)).not.toMatch(/safety|abusive|flag/);
  });

  it('flags the NEW message of a conversation, not an earlier one', async () => {
    seedConversation('conv-seed', 'client-1', 4);
    sdk.generateContent.mockResolvedValue({ text: JSON.stringify(refusal('abusive')) });

    await send({ message: 'insulte', conversationId: 'conv-seed' });

    expect(flagsOf('conv-seed')).toEqual([
      { role: 'USER', content: 'm01', flag: null },
      { role: 'ASSISTANT', content: 'm02', flag: null },
      { role: 'USER', content: 'm03', flag: null },
      { role: 'ASSISTANT', content: 'm04', flag: null },
      { role: 'USER', content: 'insulte', flag: 'ABUSIVE' },
      { role: 'ASSISTANT', content: refusal('abusive').reply, flag: null },
    ]);
  });

  it('flags the stored MASKED text, never the original', async () => {
    sdk.generateContent.mockResolvedValue({ text: JSON.stringify(refusal('off_topic')) });

    await send({ message: 'appelle le 22 123 456 pour le match' });

    expect(flagsOf('conv-1')[0]).toEqual({
      role: 'USER',
      content: 'appelle le [phone] pour le match',
      flag: 'OFF_TOPIC',
    });
  });

  it('flags the message when the backup provider (Groq) judged it', async () => {
    sdk.generateContent.mockRejectedValue(new TypeError('fetch failed'));
    groq.fetch.mockResolvedValue(groqAnswer(refusal('harmful')));

    const response = await send({ message: 'un message' });

    expect(response.status).toBe(200);
    expect(flagsOf('conv-1')[0].flag).toBe('HARMFUL');
  });

  it('flags nothing when no model answers (keyword fallback): there is no judgment', async () => {
    sdk.generateContent.mockRejectedValue(new TypeError('fetch failed'));

    const response = await send({ message: 'un message' });

    expect(response.status).toBe(200);
    expect(prismaMock.chatMessage.update).not.toHaveBeenCalled();
    expect(flagsOf('conv-1').map(({ role, flag }) => ({ role, flag }))).toEqual([
      { role: 'USER', flag: null },
      { role: 'ASSISTANT', flag: null },
    ]);
  });

  it('treats an answer without safety as invalid: it asks again, then Groq, then the fallback', async () => {
    const withoutSafety = forTheApp(GOOD);
    sdk.generateContent.mockResolvedValue({ text: JSON.stringify(withoutSafety) });

    const response = await send({ message: 'bonjour' });

    expect(response.status).toBe(200);
    expect(sdk.generateContent).toHaveBeenCalledTimes(2);
    expect(infoLog.mock.calls[0][1]).toEqual({ provider: 'fallback' });
    expect(prismaMock.chatMessage.update).not.toHaveBeenCalled();
  });

  it('flags only the id of the message of THIS request, and only with the value of the model', async () => {
    sdk.generateContent.mockResolvedValue({ text: JSON.stringify(refusal('abusive')) });

    await send({ message: 'un message' });

    expect(prismaMock.chatMessage.update).toHaveBeenCalledWith({
      where: { id: 'msg-0001' },
      data: { flag: 'ABUSIVE' },
    });
  });
});

describe('POST /api/chat: the rate limit (20 messages in 10 minutes for each user)', () => {
  const TEN_MINUTES = 10 * 60 * 1000;

  beforeEach(() => {
    // Only the clock is fake: the promises and the timers of the route keep their real behaviour.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-06T10:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  async function sendMany(count: number, userId = 'client-1') {
    const statuses: number[] = [];
    for (let index = 0; index < count; index += 1) {
      statuses.push((await send({ message: `message ${index}` }, userId)).status);
    }
    return statuses;
  }

  it('answers 20 messages, then 429 RATE_LIMITED with Retry-After in seconds', async () => {
    expect(await sendMany(20)).toEqual(Array(20).fill(200));

    const response = await send({ message: 'le 21e' });

    expect(response.status).toBe(429);
    expect(response.headers.get('retry-after')).toBe('600');
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual({
      error: { code: 'RATE_LIMITED', message: 'Too many requests. Try again later.' },
    });
  });

  it('counts down Retry-After as the time passes', async () => {
    await sendMany(20);
    vi.advanceTimersByTime(4 * 60 * 1000 + 500);

    const response = await send({ message: 'trop tot' });

    expect(response.status).toBe(429);
    expect(response.headers.get('retry-after')).toBe('360');
  });

  it('saves nothing and calls no model for a refused message', async () => {
    await sendMany(20);
    const conversations = db.conversations.length;
    const messages = db.messages.length;
    sdk.generateContent.mockClear();
    groq.fetch.mockClear();
    prismaMock.chatConversation.create.mockClear();
    prismaMock.chatMessage.create.mockClear();

    const response = await send({ message: 'le 21e' });

    expect(response.status).toBe(429);
    expect(db.conversations).toHaveLength(conversations);
    expect(db.messages).toHaveLength(messages);
    expect(prismaMock.chatConversation.create).not.toHaveBeenCalled();
    expect(prismaMock.chatMessage.create).not.toHaveBeenCalled();
    expect(sdk.generateContent).not.toHaveBeenCalled();
    expect(groq.fetch).not.toHaveBeenCalled();
  });

  it('refuses a message of an existing conversation without reading or saving anything', async () => {
    seedConversation('conv-seed', 'client-1', 2);
    await sendMany(20);
    const messages = db.messages.length;
    prismaMock.chatMessage.findMany.mockClear();
    sdk.generateContent.mockClear();

    const response = await send({ message: 'suite', conversationId: 'conv-seed' });

    expect(response.status).toBe(429);
    expect(db.messages).toHaveLength(messages);
    expect(prismaMock.chatMessage.findMany).not.toHaveBeenCalled();
    expect(sdk.generateContent).not.toHaveBeenCalled();
  });

  it('answers again when the 10 minutes have passed', async () => {
    await sendMany(20);
    expect((await send({ message: 'trop tot' })).status).toBe(429);

    vi.advanceTimersByTime(TEN_MINUTES);

    expect((await send({ message: 'de nouveau' })).status).toBe(200);
  });

  it('gives each user a separate counter', async () => {
    await sendMany(20, 'client-1');

    expect((await send({ message: 'le 21e' }, 'client-1')).status).toBe(429);
    expect((await send({ message: 'bonjour' }, 'provider-1', 'PROVIDER')).status).toBe(200);
    expect((await send({ message: 'bonjour' }, 'admin-1', 'ADMIN')).status).toBe(200);
  });

  it('does not count a message that is not valid (400)', async () => {
    for (let index = 0; index < 25; index += 1) {
      expect((await send({ message: '' })).status).toBe(400);
    }

    expect(await sendMany(20)).toEqual(Array(20).fill(200));
  });

  it('is checked after the login: a stranger gets 401, not 429', async () => {
    await sendMany(20);

    expect((await send({ message: 'bonjour' }, null)).status).toBe(401);
  });
});

// The simple diagnostic questions (docs/chatbot.md, "Questions"): the model asks, the app shows chips.
const question = (text: string, quickReplies: string[]) => ({
  reply: text,
  category: null,
  urgency: 'normal',
  action: 'ask_more',
  language: 'derja',
  safety: 'ok',
  quickReplies,
  summary: null,
});
const asModelAnswer = (value: unknown) => ({ text: JSON.stringify(value) });

describe('POST /api/chat: questions with quick replies, then providers with a summary', () => {
  const TURN_1 = question('Fhemtek. Win l sabbela bedhabt ?', ['Fl koujina', 'Fl salle de bain']);
  const TURN_2 = question('Chfet l mee ycharcher wala yetna9a9 bark ?', [
    'Ycharcher barcha',
    'Yetna9a9 bark',
    'Ma n3rafch',
  ]);
  const TURN_3 = {
    ...GOOD,
    urgency: 'urgent',
    quickReplies: [],
    summary: 'Sabbela fl koujina: l mee ycharcher barcha',
  };

  it('answers a conversation of 3 turns: question, question, providers with a summary', async () => {
    sdk.generateContent
      .mockResolvedValueOnce(asModelAnswer(TURN_1))
      .mockResolvedValueOnce(asModelAnswer(TURN_2))
      .mockResolvedValueOnce(asModelAnswer(TURN_3));

    const first = await (await send({ message: '3andi mochkla fel robinet' })).json();
    const second = await (
      await send({ message: 'Fl koujina', conversationId: first.conversationId })
    ).json();
    const third = await (
      await send({ message: 'Ycharcher barcha', conversationId: first.conversationId })
    ).json();

    expect(first).toEqual({
      conversationId: 'conv-1',
      reply: TURN_1.reply,
      category: null,
      urgency: 'normal',
      action: 'ask_more',
      language: 'derja',
      quickReplies: ['Fl koujina', 'Fl salle de bain'],
      summary: null,
      providers: [],
      need: null,
      whenChips: null,
      providerId: null,
      messageId: expect.any(String),
    });
    expect(second).toMatchObject({
      conversationId: 'conv-1',
      action: 'ask_more',
      quickReplies: ['Ycharcher barcha', 'Yetna9a9 bark', 'Ma n3rafch'],
      summary: null,
      providers: [],
      need: null,
      whenChips: null,
      providerId: null,
      messageId: expect.any(String),
    });
    expect(third).toEqual({
      conversationId: 'conv-1',
      reply: TURN_3.reply,
      category: 'plumbing',
      urgency: 'urgent',
      action: 'suggest_providers',
      language: 'derja',
      quickReplies: [],
      summary: 'Sabbela fl koujina: l mee ycharcher barcha',
      providers: [SUGGESTED_BY_DEFAULT],
      need: null,
      whenChips: {
        question: 'Waktech ?',
        options: [
          { id: 'now', label: 'Tawa' },
          { id: 'today', label: 'Lyoum' },
          { id: 'tomorrow', label: 'Ghodwa' },
          { id: 'flexible', label: 'Nkhayar nhar' },
        ],
      },
      providerId: null,
      messageId: expect.any(String),
    });
    // The model reads the whole conversation: its own questions and the answers of the client.
    expect(sentTexts(2)).toEqual([
      '3andi mochkla fel robinet',
      TURN_1.reply,
      'Fl koujina',
      TURN_2.reply,
      'Ycharcher barcha',
    ]);
    // Only texts are stored: the chips and the summary are for the app.
    expect(stored('conv-1')).toHaveLength(6);
    expect(JSON.stringify(stored('conv-1'))).not.toMatch(/quickReplies|Sabbela fl koujina/);
  });

  it('asks nothing in an emergency: no question, no chip, no summary', async () => {
    const emergency = {
      reply: 'Ouvrez les fenêtres, n’allumez rien et appelez la Protection Civile au 198.',
      category: null,
      urgency: 'urgent',
      action: 'answer',
      language: 'fr',
      safety: 'ok',
      quickReplies: [],
      summary: null,
      providers: [],
      need: null,
      whenChips: null,
      providerId: null,
      messageId: expect.any(String),
    };
    sdk.generateContent.mockResolvedValue(asModelAnswer(emergency));

    const body = await (await send({ message: 'Ça sent le gaz dans la cuisine' })).json();

    expect(body).toMatchObject({
      urgency: 'urgent',
      action: 'answer',
      quickReplies: [],
      summary: null,
      providers: [],
      need: null,
      whenChips: null,
      providerId: null,
      messageId: expect.any(String),
    });
    expect(body.reply).not.toContain('?');
  });

  it('refuses 5 quick replies: the model is asked again, then the fallback answers', async () => {
    sdk.generateContent.mockResolvedValue(
      asModelAnswer(question('Win ?', ['a', 'b', 'c', 'd', 'e'])),
    );

    const response = await send({ message: 'bonjour' });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(sdk.generateContent).toHaveBeenCalledTimes(2);
    expect(infoLog.mock.calls[0][1]).toEqual({ provider: 'fallback' });
    expect(body.quickReplies).toEqual(['Plomberie', 'Électricité', 'Climatisation', 'Serrurerie']);
  });

  it('refuses a quick reply of more than 30 characters the same way', async () => {
    sdk.generateContent.mockResolvedValue(asModelAnswer(question('Win ?', ['a'.repeat(31), 'b'])));

    await send({ message: 'bonjour' });

    expect(sdk.generateContent).toHaveBeenCalledTimes(2);
    expect(infoLog.mock.calls[0][1]).toEqual({ provider: 'fallback' });
  });

  it('refuses a summary of more than 120 characters the same way', async () => {
    sdk.generateContent.mockResolvedValue(asModelAnswer({ ...GOOD, summary: 'a'.repeat(121) }));

    await send({ message: 'bonjour' });

    expect(sdk.generateContent).toHaveBeenCalledTimes(2);
    expect(infoLog.mock.calls[0][1]).toEqual({ provider: 'fallback' });
  });

  it('asks Groq when Gemini sends invalid quick replies, and Groq answers with chips', async () => {
    sdk.generateContent.mockResolvedValue(
      asModelAnswer(question('Win ?', ['a', 'b', 'c', 'd', 'e'])),
    );
    groq.fetch.mockResolvedValue(groqAnswer(TURN_1));

    const body = await (await send({ message: '3andi mochkla fel robinet' })).json();

    expect(body.quickReplies).toEqual(['Fl koujina', 'Fl salle de bain']);
    expect(infoLog.mock.calls[0][1]).toEqual({ provider: 'groq' });
  });

  it('gives no safety to the app even with chips and a summary', async () => {
    sdk.generateContent.mockResolvedValue(asModelAnswer(TURN_3));

    const text = await (await send({ message: 'bonjour' })).text();

    expect(text).not.toContain('safety');
    expect(Object.keys(JSON.parse(text)).sort()).toEqual(
      [
        'action',
        'category',
        'conversationId',
        'language',
        'messageId',
        'providers',
        'need',
        'providerId',
        'quickReplies',
        'reply',
        'summary',
        'urgency',
        'whenChips',
      ].sort(),
    );
  });

  it('keeps chips for a question only and a summary for a request for providers only', async () => {
    sdk.generateContent.mockResolvedValueOnce(
      asModelAnswer({ ...GOOD, quickReplies: ['a', 'b'], summary: 'Fuite au robinet' }),
    );
    sdk.generateContent.mockResolvedValueOnce(
      asModelAnswer({
        ...refusal('off_topic'),
        quickReplies: ['a', 'b'],
        summary: 'Un match de foot',
      }),
    );

    const providers = await (await send({ message: 'un' })).json();
    const other = await (await send({ message: 'deux' })).json();

    expect(providers).toMatchObject({ quickReplies: [], summary: 'Fuite au robinet' });
    expect(other).toMatchObject({ action: 'answer', quickReplies: [], summary: null });
  });
});

// The language and the script of the answer. The model is a fake here: these tests check what the
// route does with its answer (the prompt itself is checked in prompt.test.ts).
describe('POST /api/chat: the script of the answer follows the last message', () => {
  const ARABIC = /[؀-ۿ]/;
  const LATIN_DERJA = {
    ...GOOD,
    reply: 'Marhba bik. Chnowa l mochkla 3andek fel dar ?',
    category: null,
    action: 'ask_more',
    language: 'derja',
  };
  const ARABIC_DERJA = {
    ...GOOD,
    reply: 'مرحبا بيك، شنوّة المشكل عندك في الدار ؟',
    category: null,
    action: 'ask_more',
    language: 'derja',
  };

  it.each([
    ['عسلامة', true],
    ['لافابو يقطر', true],
    ['3andi mochkla fel robinet', false],
    ["Fuite d'eau sous l'evier", false],
  ])('"%s": an answer in the right script is sent as it is', async (message, arabic) => {
    sdk.generateContent.mockResolvedValue(
      asModelAnswer(arabic ? ARABIC_DERJA : { ...LATIN_DERJA, reply: 'Bonjour, quel problème ?' }),
    );

    const body = await (await send({ message })).json();

    expect(ARABIC.test(body.reply)).toBe(arabic);
    expect(sdk.generateContent).toHaveBeenCalledTimes(1);
  });

  it('asks the model again with a correction hint when the answer is in Latin letters for an Arabic message', async () => {
    sdk.generateContent
      .mockResolvedValueOnce(asModelAnswer(LATIN_DERJA))
      .mockResolvedValueOnce(asModelAnswer(ARABIC_DERJA));

    const body = await (await send({ message: 'عسلامة' })).json();

    expect(body.reply).toBe(ARABIC_DERJA.reply);
    expect(sdk.generateContent).toHaveBeenCalledTimes(2);
    expect(sentTexts(1).at(-1)).toMatch(/^عسلامة\n\n\[Correction: .*Arabic letters/);
    expect(sentTexts(0).at(-1)).toBe('عسلامة');
  });

  it('answers with the template in Arabic letters when the model keeps the wrong script', async () => {
    sdk.generateContent.mockResolvedValue(asModelAnswer(LATIN_DERJA));

    const response = await send({ message: 'لافابو يقطر' });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(ARABIC.test(body.reply)).toBe(true);
    expect(body.language).toBe('derja');
    expect(sdk.generateContent).toHaveBeenCalledTimes(2);
  });

  it('follows the last message when the client changes from French to Arabic letters in one conversation', async () => {
    sdk.generateContent
      .mockResolvedValueOnce(
        asModelAnswer({ ...LATIN_DERJA, reply: 'Bonjour, quel problème ?', language: 'fr' }),
      )
      .mockResolvedValueOnce(asModelAnswer(LATIN_DERJA))
      .mockResolvedValueOnce(asModelAnswer(ARABIC_DERJA));

    const first = await (await send({ message: 'Bonjour' })).json();
    const second = await (
      await send({ message: 'عسلامة', conversationId: first.conversationId })
    ).json();

    expect(ARABIC.test(first.reply)).toBe(false);
    expect(ARABIC.test(second.reply)).toBe(true);
    // The second request carries the French turn as history, and the hint on its last message only.
    expect(sentTexts(1).at(-1)).toBe('عسلامة');
    expect(sentTexts(2).at(-1)).toMatch(/\[Correction:/);
  });

  it('does not save the correction hint in the conversation', async () => {
    sdk.generateContent
      .mockResolvedValueOnce(asModelAnswer(LATIN_DERJA))
      .mockResolvedValueOnce(asModelAnswer(ARABIC_DERJA));

    await send({ message: 'عسلامة' });

    expect(db.messages.map((message) => message.content).join(' ')).not.toContain('Correction');
  });
});
