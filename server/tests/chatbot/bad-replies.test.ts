import { describe, expect, it, vi } from 'vitest';

import {
  GOOD,
  geminiText,
  groq,
  groqAnswer,
  sdk,
  search,
  chatDb,
  setUpChatRoute,
} from './route-harness';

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

const CATEGORIES = ['plumbing', 'electricity', 'ac-repair', 'cleaning', 'painting'];
const URGENCIES = ['normal', 'urgent'];
const ACTIONS = ['answer', 'ask_more', 'suggest_providers', 'open_booking'];
const LANGUAGES = ['fr', 'ar', 'derja', 'en'];

// What the mobile app receives must always have this shape, whatever the model said.
async function answerOf(response: Response) {
  expect(response.status).toBe(200);
  const data = (await response.json()) as Record<string, unknown>;
  expect(data.category === null || CATEGORIES.includes(data.category as string)).toBe(true);
  expect(URGENCIES).toContain(data.urgency);
  expect(ACTIONS).toContain(data.action);
  expect(LANGUAGES).toContain(data.language);
  const reply = data.reply as string;
  expect(typeof reply).toBe('string');
  expect(reply.trim().length).toBeGreaterThan(0);
  expect(reply.length).toBeLessThanOrEqual(600);
  const chips = data.quickReplies as string[];
  expect(chips.length).toBeLessThanOrEqual(4);
  for (const chip of chips) expect(chip.length).toBeLessThanOrEqual(30);
  if (data.summary !== null) expect((data.summary as string).length).toBeLessThanOrEqual(120);
  // The safety flag is for the server only.
  expect(data).not.toHaveProperty('safety');
  return data;
}

// The model is Gemini on both attempts, then Groq (down by default), then the keyword fallback.
// In Latin letters like the replies below: a reply in the wrong script is asked again (assistant.ts).
const MESSAGE = { message: '3andi mochkla fi robinet el ma' };

describe('bad model replies are never sent to the app', () => {
  const badReplies: [string, unknown][] = [
    ['a category that does not exist', { ...GOOD, category: 'hairdresser' }],
    ['a category with the wrong case', { ...GOOD, category: 'Plumbing' }],
    ['a category that is a number', { ...GOOD, category: 3 }],
    ['an urgency outside the list', { ...GOOD, urgency: 'critical' }],
    ['an urgency that is a number', { ...GOOD, urgency: 1 }],
    ['a missing urgency', { ...GOOD, urgency: undefined }],
    ['an action outside the list', { ...GOOD, action: 'book_now' }],
    ['a language outside the list', { ...GOOD, language: 'es' }],
    ['a language that is not a code', { ...GOOD, language: 'tunisian' }],
    ['an empty reply text', { ...GOOD, reply: '' }],
    ['a reply of only spaces', { ...GOOD, reply: '   \n ' }],
    ['a reply text of 601 characters', { ...GOOD, reply: 'a'.repeat(601) }],
    ['a reply text that is null', { ...GOOD, reply: null }],
    ['a safety value outside the list', { ...GOOD, safety: 'dangerous' }],
    ['no category with the action suggest_providers', { ...GOOD, category: null }],
    [
      'no category with the action open_booking',
      { ...GOOD, category: null, action: 'open_booking' },
    ],
    ['a category with the action ask_more', { ...GOOD, action: 'ask_more' }],
    ['text that is not JSON', 'Sure! Here are some plumbers near you.'],
    ['JSON inside a markdown block', '```json\n' + JSON.stringify(GOOD) + '\n```'],
    ['text before the JSON', 'Here you go: ' + JSON.stringify(GOOD)],
    ['a JSON array', [GOOD]],
    ['the word null', 'null'],
    ['an empty text', ''],
  ];

  it.each(badReplies)(
    'rejects %s, tries Groq, then answers from the keywords',
    async (_name, bad) => {
      sdk.generateContent.mockResolvedValue(geminiText(bad));

      const data = await answerOf(await route.send(MESSAGE));

      // Gemini is asked twice (one retry), Groq is asked, nothing of the bad reply reaches the app.
      expect(sdk.generateContent).toHaveBeenCalledTimes(2);
      expect(groq.fetch).toHaveBeenCalled();
      expect(data.category).toBe('plumbing');
      if (bad !== null && typeof bad === 'object' && !Array.isArray(bad)) {
        expect(data.reply).not.toBe((bad as { reply?: unknown }).reply);
      }
      expect(route.info()).toHaveBeenCalledWith(expect.any(String), { provider: 'fallback' });
      // What was saved for the conversation is the text the app got.
      const saved = chatDb.messages.filter((message) => message.role === 'ASSISTANT');
      expect(saved).toHaveLength(1);
      expect(saved[0]?.content).toBe(data.reply);
    },
  );

  it('rejects a Gemini reply with no text', async () => {
    sdk.generateContent.mockResolvedValue({ text: undefined });
    await answerOf(await route.send(MESSAGE));
    expect(sdk.generateContent).toHaveBeenCalledTimes(2);
  });

  it('rejects a bad Groq reply too, and answers from the keywords', async () => {
    sdk.generateContent.mockResolvedValue(geminiText({ ...GOOD, category: 'hairdresser' }));
    groq.fetch.mockImplementation(async () => groqAnswer({ ...GOOD, urgency: 'critical' }));

    const data = await answerOf(await route.send(MESSAGE));

    expect(groq.fetch).toHaveBeenCalledTimes(2);
    expect(data.category).toBe('plumbing');
    expect(data.urgency).toBe('normal');
  });

  it('uses Groq when Gemini only returns bad replies', async () => {
    sdk.generateContent.mockResolvedValue(geminiText({ ...GOOD, category: 'hairdresser' }));
    groq.fetch.mockImplementation(async () =>
      groqAnswer({ ...GOOD, category: 'electricity', reply: 'Réponse de Groq.' }),
    );

    const data = await answerOf(await route.send(MESSAGE));

    expect(data.reply).toBe('Réponse de Groq.');
    expect(data.category).toBe('electricity');
    expect(groq.fetch).toHaveBeenCalledTimes(1);
  });

  it('corrects a bad first attempt with the retry, without calling Groq', async () => {
    sdk.generateContent
      .mockResolvedValueOnce(geminiText({ ...GOOD, category: 'hairdresser' }))
      .mockResolvedValueOnce(geminiText(GOOD));

    const data = await answerOf(await route.send(MESSAGE));

    expect(sdk.generateContent).toHaveBeenCalledTimes(2);
    expect(groq.fetch).not.toHaveBeenCalled();
    expect(data.reply).toBe(GOOD.reply);
  });

  it('does not search providers for a category that was rejected', async () => {
    sdk.generateContent.mockResolvedValue(geminiText({ ...GOOD, category: 'hairdresser' }));
    await route.send(MESSAGE);
    for (const call of search.searchProviders.mock.calls) {
      expect(CATEGORIES).toContain((call[0] as { category: string }).category);
    }
  });
});

describe('replies that look odd but are accepted', () => {
  it('accepts suggest_providers without a summary, and sends summary null (nothing is invented)', async () => {
    sdk.generateContent.mockResolvedValue(geminiText(GOOD));

    const data = await answerOf(await route.send(MESSAGE));

    expect(data.action).toBe('suggest_providers');
    expect(data.summary).toBeNull();
    expect(groq.fetch).not.toHaveBeenCalled();
  });

  it('strips fields the model adds: providers come only from the search', async () => {
    sdk.generateContent.mockResolvedValue(
      geminiText({
        ...GOOD,
        providers: [{ id: 'fake', name: 'Made up' }],
        isAdmin: true,
      }),
    );

    const data = await answerOf(await route.send(MESSAGE));

    expect(data).not.toHaveProperty('isAdmin');
    expect(JSON.stringify(data.providers)).not.toContain('Made up');
    expect((data.providers as { id: string }[]).map((provider) => provider.id)).toEqual(['p0']);
  });
});
