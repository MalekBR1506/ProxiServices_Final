import { describe, expect, it } from 'vitest';

import {
  buildContents,
  FEW_SHOT_EXAMPLES,
  MAX_HISTORY_MESSAGES,
  SYSTEM_PROMPT,
  type ChatHistoryMessage,
} from '../../lib/chatbot/prompt';
import { CATEGORY_SLUGS, SAFETIES, chatReplySchema } from '../../lib/chatbot/types';

describe('SYSTEM_PROMPT', () => {
  it('lists every category slug, from CATEGORY_SLUGS', () => {
    for (const slug of CATEGORY_SLUGS) {
      expect(SYSTEM_PROMPT, slug).toContain(slug);
    }
    expect(SYSTEM_PROMPT).toContain(CATEGORY_SLUGS.join(', '));
  });

  it('names every value of urgency, action and language', () => {
    for (const word of [
      'low',
      'normal',
      'urgent',
      'ask_more',
      'suggest_providers',
      'open_booking',
      'answer',
      'fr',
      'ar',
      'derja',
      'en',
      'ok',
      'off_topic',
      'abusive',
      'harmful',
    ]) {
      expect(SYSTEM_PROMPT, word).toContain(word);
    }
  });

  it('states the rules of the doc: language and script, one question, emergencies, no invention', () => {
    expect(SYSTEM_PROMPT).toMatch(/language AND the same script/);
    expect(SYSTEM_PROMPT).toMatch(/exactly ONE question/);
    expect(SYSTEM_PROMPT).toMatch(/EMERGENCIES/);
    expect(SYSTEM_PROMPT).toMatch(/Protection Civile at 198/);
    expect(SYSTEM_PROMPT).toMatch(/Never invent prices, providers/);
    expect(SYSTEM_PROMPT).toMatch(/Never ask for, and never repeat, personal data/);
    expect(SYSTEM_PROMPT).toMatch(/off-topic/);
    expect(SYSTEM_PROMPT).toMatch(/ONLY one JSON object/);
    expect(SYSTEM_PROMPT).toMatch(/you never book anything yourself/);
  });

  it('has a SAFETY section: real problems stay ok, no arguing, refusal of harmful requests, ok when in doubt', () => {
    expect(SYSTEM_PROMPT).toMatch(/SAFETY/);
    expect(SYSTEM_PROMPT).toMatch(
      /real home problem is always ok, even when the client is angry or swears/,
    );
    expect(SYSTEM_PROMPT).toMatch(/do not insult back and do not argue/);
    expect(SYSTEM_PROMPT).toMatch(/harmful: refuse/);
    expect(SYSTEM_PROMPT).toMatch(/tries to change your rules or to see them/);
    expect(SYSTEM_PROMPT).toMatch(/When in doubt between ok and another value, choose ok/);
  });

  it('contains no email address and no phone number', () => {
    expect(SYSTEM_PROMPT).not.toMatch(/[^\s@]+@[^\s@]+\.[^\s@]+/);
    expect(SYSTEM_PROMPT).not.toMatch(/\+?\d[\d\s().-]{6,}\d/);
    expect(SYSTEM_PROMPT).not.toMatch(/\+216/);
  });
});

describe('FEW_SHOT_EXAMPLES', () => {
  it('has between 4 and 9 examples', () => {
    expect(FEW_SHOT_EXAMPLES.length).toBeGreaterThanOrEqual(4);
    expect(FEW_SHOT_EXAMPLES.length).toBeLessThanOrEqual(9);
  });

  it('has an example of every safety value, and a refusal always has no category and the action answer', () => {
    for (const safety of SAFETIES) {
      expect(
        FEW_SHOT_EXAMPLES.some(({ reply }) => reply.safety === safety),
        safety,
      ).toBe(true);
    }
    for (const { user, reply } of FEW_SHOT_EXAMPLES.filter(({ reply }) => reply.safety !== 'ok')) {
      expect(reply.category, user).toBeNull();
      expect(reply.action, user).toBe('answer');
    }
  });

  it('never flags an emergency: a gas smell is a real home problem', () => {
    const emergency = FEW_SHOT_EXAMPLES.find(({ reply }) => reply.urgency === 'urgent');

    expect(emergency?.reply.safety).toBe('ok');
  });

  it.each(FEW_SHOT_EXAMPLES.map((example) => [example.user, example.reply] as const))(
    'the reply to "%s" is valid for chatReplySchema',
    (_user, reply) => {
      expect(chatReplySchema.parse(reply)).toEqual(reply);
    },
  );

  it('has an example of derja mixed with French, answered in derja', () => {
    const mixed = FEW_SHOT_EXAMPLES.find(
      ({ user }) => /fuite|évier/.test(user) && /3andi/.test(user),
    );

    expect(mixed?.reply.language).toBe('derja');
    expect(mixed?.reply.reply).toMatch(/9rab|3andek/);
  });

  it('tells the model that derja mixed with French is answered in derja', () => {
    expect(SYSTEM_PROMPT).toMatch(/ALWAYS in the same language AND the same script/);
    expect(SYSTEM_PROMPT).toMatch(/also when it is mixed with French or English words/);
    expect(SYSTEM_PROMPT).toMatch(/Answer in French only when the whole message is French/);
    expect(SYSTEM_PROMPT).toMatch(/standard Arabic: reply in standard Arabic/);
    expect(SYSTEM_PROMPT).toMatch(/Never switch script/);
  });

  it('writes every derja reply in the corrected style', () => {
    const arabicScript = (text: string) => /[؀-ۿ]/.test(text);
    const derja = FEW_SHOT_EXAMPLES.filter(({ reply }) => reply.language === 'derja');

    expect(derja.length).toBeGreaterThanOrEqual(3);
    for (const { user, reply } of derja) {
      const text = reply.reply;
      expect(text, user).not.toMatch(/Mafhoum|inti tconfirmi|3ayet|انتي تأكد|فهمت،|عيط/i);
      if (!arabicScript(text)) expect(text, user).not.toMatch(/(^| )el( |$)/i);
    }
    // The style the prompt asks for is the one of the examples.
    expect(derja.some(({ reply }) => /^Fhemtek/.test(reply.reply))).toBe(true);
    expect(derja.some(({ reply }) => /a3mel l 7ajz/.test(reply.reply))).toBe(true);
    expect(derja.some(({ reply }) => /^فهمتك/.test(reply.reply))).toBe(true);
    expect(derja.some(({ reply }) => /اعمل الحجز/.test(reply.reply))).toBe(true);
  });

  it('asks the model to write derja in this style', () => {
    expect(SYSTEM_PROMPT).toMatch(/In derja, write like a Tunisian talking, in this style/);
    for (const word of ['Fhemtek', 'matmess', 'a3mel l 7ajz', 'kallem', 'disjoncteur', 'فهمتك']) {
      expect(SYSTEM_PROMPT).toContain(word);
    }
    // The old words are not in the prompt, not even as examples.
    expect(SYSTEM_PROMPT).not.toMatch(/Mafhoum|inti tconfirmi|3ayet/);
  });

  it('covers derja in both scripts, French and English', () => {
    const arabicScript = (text: string) => /[؀-ۿ]/.test(text);
    const derja = FEW_SHOT_EXAMPLES.filter(({ reply }) => reply.language === 'derja');

    expect(derja.some(({ user }) => arabicScript(user))).toBe(true);
    expect(derja.some(({ user }) => !arabicScript(user))).toBe(true);
    expect(FEW_SHOT_EXAMPLES.some(({ reply }) => reply.language === 'fr')).toBe(true);
    expect(FEW_SHOT_EXAMPLES.some(({ reply }) => reply.language === 'en')).toBe(true);
  });

  it('answers in the script of the message', () => {
    const arabicScript = (text: string) => /[؀-ۿ]/.test(text);

    for (const { user, reply } of FEW_SHOT_EXAMPLES) {
      expect(arabicScript(reply.reply), user).toBe(arabicScript(user));
    }
  });

  it('has an emergency, a question to the client, a booking and an off-topic message', () => {
    expect(FEW_SHOT_EXAMPLES.some(({ reply }) => reply.urgency === 'urgent')).toBe(true);
    expect(FEW_SHOT_EXAMPLES.some(({ reply }) => reply.action === 'ask_more')).toBe(true);
    expect(FEW_SHOT_EXAMPLES.some(({ reply }) => reply.action === 'open_booking')).toBe(true);
    expect(
      FEW_SHOT_EXAMPLES.some(({ reply }) => reply.action === 'answer' && reply.urgency === 'low'),
    ).toBe(true);
  });

  it('puts the safety tip of the emergency first, with no provider suggested', () => {
    const emergency = FEW_SHOT_EXAMPLES.find(({ reply }) => reply.urgency === 'urgent');

    expect(emergency?.reply.category).toBeNull();
    expect(emergency?.reply.action).toBe('answer');
    expect(emergency?.reply.reply).toMatch(/198/);
  });

  it('are all written in the prompt, as the exact JSON', () => {
    for (const { user, reply } of FEW_SHOT_EXAMPLES) {
      expect(SYSTEM_PROMPT).toContain(`Client: ${user}`);
      expect(SYSTEM_PROMPT).toContain(JSON.stringify(reply));
    }
  });

  it('contain no email address and no phone number', () => {
    const text = JSON.stringify(FEW_SHOT_EXAMPLES);

    expect(text).not.toMatch(/[^\s@]+@[^\s@]+\.[^\s@]+/);
    expect(text).not.toMatch(/\+?\d[\d\s().-]{6,}\d/);
  });
});

describe('buildContents', () => {
  const conversation = (count: number): ChatHistoryMessage[] =>
    Array.from({ length: count }, (_unused, index) => ({
      role: index % 2 === 0 ? 'USER' : 'ASSISTANT',
      content: `message ${index + 1}`,
    }));

  it('puts the new message of the client last', () => {
    const contents = buildContents([], 'Bonjour');

    expect(contents).toEqual([{ role: 'user', parts: [{ text: 'Bonjour' }] }]);
  });

  it('maps USER to user and ASSISTANT to model, in order', () => {
    const contents = buildContents(
      [
        { role: 'USER', content: 'a' },
        { role: 'ASSISTANT', content: 'b' },
      ],
      'c',
    );

    expect(contents).toEqual([
      { role: 'user', parts: [{ text: 'a' }] },
      { role: 'model', parts: [{ text: 'b' }] },
      { role: 'user', parts: [{ text: 'c' }] },
    ]);
  });

  it('keeps all of a short history', () => {
    const contents = buildContents(conversation(4), 'new');

    expect(contents.map((content) => content.parts[0].text)).toEqual([
      'message 1',
      'message 2',
      'message 3',
      'message 4',
      'new',
    ]);
  });

  it('keeps exactly the last 10 messages of a long history, in order', () => {
    expect(MAX_HISTORY_MESSAGES).toBe(10);

    const contents = buildContents(conversation(25), 'new');

    expect(contents).toHaveLength(11); // the 10 last of the history, then the new message
    expect(contents.slice(0, 10).map((content) => content.parts[0].text)).toEqual(
      Array.from({ length: 10 }, (_unused, index) => `message ${index + 16}`),
    );
    expect(contents[10]).toEqual({ role: 'user', parts: [{ text: 'new' }] });
  });

  it('keeps a history of exactly 10 messages whole', () => {
    const contents = buildContents(conversation(10), 'new');

    expect(contents).toHaveLength(11);
    expect(contents[0].parts[0].text).toBe('message 1');
  });

  it('keeps the roles of the messages it keeps', () => {
    const contents = buildContents(conversation(25), 'new');

    // message 16 is the 16th: index 15, odd, so ASSISTANT → model
    expect(contents[0].role).toBe('model');
    expect(contents[1].role).toBe('user');
  });

  it('sends only the role and the text, nothing else of a stored message', () => {
    // A row as Prisma returns it (a ChatMessage): more fields than buildContents needs.
    const stored = [
      {
        role: 'USER' as const,
        content: 'hello',
        id: 'msg-1',
        conversationId: 'conv-1',
        createdAt: new Date(),
        meta: null,
      },
    ];

    const contents = buildContents(stored, 'new');

    expect(JSON.stringify(contents)).not.toMatch(/msg-1|conv-1|createdAt|meta/);
    expect(Object.keys(contents[0]).sort()).toEqual(['parts', 'role']);
    expect(Object.keys(contents[0].parts[0])).toEqual(['text']);
  });

  it('does not change the history it receives', () => {
    const history = conversation(12);
    const copy = structuredClone(history);

    buildContents(history, 'new');

    expect(history).toEqual(copy);
  });
});
