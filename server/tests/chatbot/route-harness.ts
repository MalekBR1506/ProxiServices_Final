import { afterEach, beforeEach, expect, vi } from 'vitest';

// A fake world for POST /api/chat, shared by the tests that send many messages through the real route.
// No database, no Gemini, no Groq, no network: Prisma keeps users, conversations and messages in memory,
// the Gemini SDK and `fetch` (Groq) are fakes that tests program. Everything between them (the guard, the
// validation, the masking, the prompt, the validation of the model's answer, the fallback) is the real code.
//
// A test file registers the fakes at its top, then calls setUpChatRoute():
//
//   vi.mock('@/lib/prisma', async () => ({ prisma: (await import('./route-harness')).prismaMock }));
//   vi.mock('@/lib/search/query', async () => ({
//     searchProviders: (await import('./route-harness')).search.searchProviders,
//   }));
//   vi.mock('@google/genai', async () => {
//     const { sdk } = await import('./route-harness');
//     return { GoogleGenAI: class { models = { generateContent: sdk.generateContent }; } };
//   });
//   const route = setUpChatRoute();
//
// (tests/chatbot/chat-route.test.ts has its own copy of this setup and is not changed.)

export const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';
const SECRET = 'test-secret-for-chat-route-tests-0123456789abcdef';
const KEY = 'test-key-that-must-never-leak-0123456789';
const GROQ_KEY = 'test-groq-key-that-must-never-leak-0123456789';

type Role = 'USER' | 'ASSISTANT';
type StoredMessage = {
  id: string;
  conversationId: string;
  role: Role;
  content: string;
  flag: string | null;
  createdAt: Date;
};
type OrderBy = Record<string, 'asc' | 'desc'>[];

export const chatDb = {
  users: [] as Record<string, unknown>[],
  conversations: [] as { id: string; userId: string | null }[],
  messages: [] as StoredMessage[],
  clock: 0,
  counter: 0,
  add(conversationId: string, role: Role, content: string): string {
    chatDb.clock += 1;
    chatDb.counter += 1;
    const id = `msg-${String(chatDb.counter).padStart(4, '0')}`;
    chatDb.messages.push({
      id,
      conversationId,
      role,
      content,
      flag: null,
      createdAt: new Date(Date.UTC(2026, 11, 5, 10, 0, 0) + chatDb.clock * 1000),
    });
    return id;
  },
  reset() {
    chatDb.users = [
      person('client-1', 'CLIENT'),
      person('provider-1', 'PROVIDER'),
      person('admin-1', 'ADMIN'),
    ];
    chatDb.conversations = [];
    chatDb.messages = [];
    chatDb.clock = 0;
    chatDb.counter = 0;
  },
};

export function person(id: string, role: string) {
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

export const prismaMock = {
  user: { findUnique: vi.fn() },
  chatConversation: {
    findFirst: vi.fn(async ({ where }: { where: { id: string; userId?: string } }) => {
      const found = chatDb.conversations.find(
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
        data: { userId: string; messages: { create: { role: Role; content: string } } };
      }) => {
        const id = `conv-${chatDb.conversations.length + 1}`;
        chatDb.conversations.push({ id, userId: data.userId });
        const messageId = chatDb.add(id, data.messages.create.role, data.messages.create.content);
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
        const rows = chatDb.messages.filter(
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
      async ({ data }: { data: { conversationId: string; role: Role; content: string } }) => ({
        id: chatDb.add(data.conversationId, data.role, data.content),
      }),
    ),
    update: vi.fn(async ({ where, data }: { where: { id: string }; data: { flag: string } }) => {
      const message = chatDb.messages.find((candidate) => candidate.id === where.id);
      if (!message) throw new Error('no such message');
      message.flag = data.flag;
      return { id: message.id };
    }),
  },
};

// Rania's search of providers: tested on its own (tests/search). By default it finds one provider (a test that needs an empty list sets it).
export const search = { searchProviders: vi.fn() };

// The one provider the search finds by default: the fields the chatbot reads from a search item.
export const ONE_PROVIDER = {
  id: 'p0',
  name: 'Provider p0',
  delegation: 'Ben Arous',
  latitude: 36.75,
  longitude: 10.22,
  ratingAvg: 4.5,
  ratingCount: 10,
  categories: [],
  services: [{ id: 'p0-a', title: 'A', priceMin: 40, priceMax: 90, durationMin: 60 }],
};

// The Gemini SDK, and `fetch` for the backup provider (Groq).
export const sdk = { generateContent: vi.fn() };
export const groq = { fetch: vi.fn() };

// A valid answer of the model, and what Groq's HTTP answer looks like around a value.
export const GOOD = {
  reply: 'Mafhoum, mochkla fil robinet. Hethom plombiers 9rab lik.',
  category: 'plumbing',
  urgency: 'normal',
  action: 'suggest_providers',
  language: 'derja',
  safety: 'ok',
} as const;

export const geminiText = (value: unknown) => ({
  text: typeof value === 'string' ? value : JSON.stringify(value),
});
export const groqAnswer = (value: unknown) =>
  new Response(
    JSON.stringify({
      choices: [
        { message: { content: typeof value === 'string' ? value : JSON.stringify(value) } },
      ],
    }),
  );

export type ChatRouteHarness = {
  send: (body: unknown, userId?: string | null, role?: string) => Promise<Response>;
  /** console.info calls: the provider that answered. */
  info: () => ReturnType<typeof vi.spyOn>;
  /** console.error calls: the provider that failed, and why. */
  error: () => ReturnType<typeof vi.spyOn>;
};

// Registers beforeEach / afterEach for the test file that calls it. Also the guard against the network:
// `fetch` is the fake, and after every test the only URL that was ever asked is Groq's (to the fake).
export function setUpChatRoute(): ChatRouteHarness {
  let errorLog: ReturnType<typeof vi.spyOn>;
  let infoLog: ReturnType<typeof vi.spyOn>;

  beforeEach(async () => {
    // Loaded here, not at the top: the route imports the fakes that this file exports.
    const { resetRateLimits } = await import('@/lib/rate-limit');
    resetRateLimits();
    vi.stubEnv('JWT_SECRET', SECRET);
    vi.stubEnv('LLM_API_KEY', KEY);
    vi.stubEnv('LLM_MODEL', 'test-model-name');
    vi.stubEnv('GROQ_API_KEY', GROQ_KEY);
    vi.stubEnv('GROQ_MODEL', 'test-groq-model-name');
    // By default Groq is down: a test that needs it to answer says so.
    groq.fetch.mockReset().mockRejectedValue(new TypeError('fetch failed'));
    vi.stubGlobal('fetch', groq.fetch);
    chatDb.reset();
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
      const row = chatDb.users.find((candidate) => candidate.id === where.id);
      return row
        ? Object.fromEntries(Object.keys(select).map((key) => [key, row[key] ?? null]))
        : null;
    });
    sdk.generateContent.mockReset().mockResolvedValue(geminiText(GOOD));
    search.searchProviders.mockReset().mockResolvedValue({ items: [ONE_PROVIDER] });
    errorLog = vi.spyOn(console, 'error').mockImplementation(() => {});
    infoLog = vi.spyOn(console, 'info').mockImplementation(() => {});
  });

  afterEach(() => {
    // Nothing in this world reaches the network: fetch is the fake, and it was only asked for Groq.
    expect(globalThis.fetch).toBe(groq.fetch);
    for (const call of groq.fetch.mock.calls) expect(call[0]).toBe(GROQ_URL);
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  return {
    async send(body, userId = 'client-1', role = 'CLIENT') {
      const { POST } = await import('@/app/api/chat/route');
      const { signToken } = await import('@/lib/auth/session');
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (userId) {
        headers.Authorization = `Bearer ${await signToken({ userId, role: role as 'CLIENT' })}`;
      }
      return POST(
        new Request('http://localhost/api/chat', {
          method: 'POST',
          headers,
          body: typeof body === 'string' ? body : JSON.stringify(body),
        }),
      );
    },
    info: () => infoLog,
    error: () => errorLog,
  };
}
