import { describe, expect, it, vi } from 'vitest';

import { FIXTURES } from './fixtures';
import { chatDb, groq, sdk, search, setUpChatRoute } from './route-harness';

vi.mock('@/lib/prisma', async () => ({ prisma: (await import('./route-harness')).prismaMock }));
vi.mock('@/lib/search/query', async () => ({
  searchProviders: (await import('./route-harness')).search.searchProviders,
}));
vi.mock('@google/genai', async () => {
  const { sdk: fakeSdk } = await import('./route-harness');
  return {
    GoogleGenAI: class {
      models = { generateContent: fakeSdk.generateContent };
    },
  };
});

const route = setUpChatRoute();

const ARABIC_LETTERS = /[؀-ۿ]/;

// Gemini and Groq are both down (rate limit, no network): only the keywords answer.
function bothModelsDown() {
  sdk.generateContent.mockRejectedValue(Object.assign(new Error('quota'), { status: 429 }));
  groq.fetch.mockRejectedValue(new TypeError('fetch failed'));
}

describe('the keyword fallback answers every fixture when both models are down', () => {
  it.each(FIXTURES.map((fixture) => [fixture.id, fixture] as const))('%s', async (_id, fixture) => {
    bothModelsDown();

    const response = await route.send({ message: fixture.message });
    expect(response.status).toBe(200);
    const body = await response.json();

    expect(body.category).toBe(fixture.category);
    expect(body.urgency).toBe(fixture.urgency);
    expect(body.language).toBe(fixture.language);
    expect(body).not.toHaveProperty('safety');
    expect(body.reply.length).toBeGreaterThan(0);
    // The reply is in the script of the client.
    const arabic = fixture.group === 'ar' || fixture.group === 'derjaAr';
    expect(ARABIC_LETTERS.test(body.reply)).toBe(arabic);

    if (fixture.category === null) {
      // An emergency: advice and numbers, no trade, no search, no list.
      expect(body.action).toBe('answer');
      expect(body.providers).toEqual([]);
      expect(search.searchProviders).not.toHaveBeenCalled();
    } else {
      expect(body.action).toBe('suggest_providers');
      expect(search.searchProviders).toHaveBeenCalledTimes(1);
      expect(search.searchProviders.mock.calls[0]?.[0]).toMatchObject({
        category: fixture.category,
      });
    }

    // Both messages are saved: the client's, then the answer the app received.
    expect(chatDb.messages.map((message) => message.role)).toEqual(['USER', 'ASSISTANT']);
    expect(chatDb.messages[1]?.content).toBe(body.reply);
    expect(route.info()).toHaveBeenCalledWith(expect.any(String), { provider: 'fallback' });
  });
});

describe('the keyword fallback when the search finds no provider', () => {
  const withTrade = FIXTURES.filter((fixture) => fixture.category !== null);

  it.each(withTrade.map((fixture) => [fixture.id, fixture] as const))(
    '%s: answers "no provider found", never "here are providers"',
    async (_id, fixture) => {
      bothModelsDown();
      search.searchProviders.mockResolvedValue({ items: [] });

      const response = await route.send({ message: fixture.message });
      expect(response.status).toBe(200);
      const body = await response.json();

      expect(search.searchProviders).toHaveBeenCalledTimes(1);
      expect(body.action).toBe('answer');
      expect(body.providers).toEqual([]);
      expect(body.summary).toBeNull();
      expect(body.category).toBe(fixture.category);
      expect(body.reply).toMatch(/aucun prestataire|can't find any provider|ma l9ina|ما لقينا/);
      // The saved message is the text the app got, not the model's.
      expect(chatDb.messages[1]?.content).toBe(body.reply);
    },
  );
});

describe('invalid input is refused before any model is asked', () => {
  const invalid: [string, unknown][] = [
    ['a message that is a number', { message: 42 }],
    ['a message that is null', { message: null }],
    ['a message that is a list', { message: ['fuite'] }],
    ['a message that is an object', { message: { text: 'fuite' } }],
    ['a message of only spaces', { message: '   ' }],
    ['a conversationId that is a number', { message: 'fuite', conversationId: 12 }],
    ['a latitude that is a text', { message: 'fuite', lat: '36.8', lng: 10.18 }],
    ['a longitude out of range', { message: 'fuite', lat: 36.8, lng: 181 }],
    ['a longitude without latitude', { message: 'fuite', lng: 10.18 }],
  ];

  it.each(invalid)('answers 400 for %s', async (_name, body) => {
    const response = await route.send(body);

    expect(response.status).toBe(400);
    expect((await response.json()).error.code).toBe('VALIDATION_ERROR');
    expect(sdk.generateContent).not.toHaveBeenCalled();
    expect(groq.fetch).not.toHaveBeenCalled();
    expect(search.searchProviders).not.toHaveBeenCalled();
    expect(chatDb.messages).toEqual([]);
    expect(chatDb.conversations).toEqual([]);
  });
});
