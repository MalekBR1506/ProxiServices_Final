import { describe, expect, it } from 'vitest';

import {
  buildContents,
  FEW_SHOT_EXAMPLES,
  MULTI_TURN_EXAMPLES,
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
  it('has between 4 and 18 examples', () => {
    expect(FEW_SHOT_EXAMPLES.length).toBeGreaterThanOrEqual(4);
    expect(FEW_SHOT_EXAMPLES.length).toBeLessThanOrEqual(18);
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
    expect(SYSTEM_PROMPT).toMatch(
      /In derja, write like a Tunisian talking, in the script of the client/,
    );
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
      const shown = {
        ...reply,
        quickReplies: reply.quickReplies ?? [],
        summary: reply.summary ?? null,
      };
      expect(SYSTEM_PROMPT).toContain(JSON.stringify(shown));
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

describe('the simple diagnostic questions', () => {
  it('tells the model the rules of the questions', () => {
    expect(SYSTEM_PROMPT).toMatch(/up to 3 SHORT questions/);
    expect(SYSTEM_PROMPT).toMatch(/ONE per message/);
    expect(SYSTEM_PROMPT).toMatch(/by looking or listening, with no technical word/);
    expect(SYSTEM_PROMPT).toMatch(/Stop asking as soon as the problem is clear/);
    expect(SYSTEM_PROMPT).toMatch(/In an emergency .* ask NOTHING/);
    expect(SYSTEM_PROMPT).toMatch(/"quickReplies": 2 to 4 short answers \(30 characters at most/);
    expect(SYSTEM_PROMPT).toMatch(/set "summary" to one short line/);
  });

  it('lists the two new fields in the output format', () => {
    expect(SYSTEM_PROMPT).toMatch(/- quickReplies: a list of 0 to 4 short answers/);
    expect(SYSTEM_PROMPT).toMatch(/- summary: one short line about the problem/);
  });

  it('has 4 conversations: derja in Latin letters, French, derja in Arabic letters, and French then Arabic letters', () => {
    expect(MULTI_TURN_EXAMPLES).toHaveLength(4);
    expect(MULTI_TURN_EXAMPLES.map(({ turns }) => turns[0].reply.language)).toEqual([
      'derja',
      'fr',
      'derja',
      'fr',
    ]);
    expect(MULTI_TURN_EXAMPLES.map(({ turns }) => turns.length)).toEqual([3, 3, 3, 2]);
  });

  it.each(MULTI_TURN_EXAMPLES.map(({ turns }, index) => [index, turns] as const))(
    'conversation %i: valid answers, one question per message, then providers with a summary',
    (_index, turns) => {
      for (const { user, reply } of turns) {
        expect(chatReplySchema.parse(reply), user).toEqual(reply);
      }
      const replies = turns.map(({ reply }) => reply);
      const last = replies[replies.length - 1];
      for (const question of replies.slice(0, -1)) {
        expect(question.action).toBe('ask_more');
        expect(question.category).toBeNull();
        expect(question.summary).toBeNull();
        expect(question.quickReplies?.length).toBeGreaterThanOrEqual(2);
        expect(question.reply.match(/[?؟]/g)).toHaveLength(1);
      }
      expect(last.action).toBe('suggest_providers');
      expect(last.category).not.toBeNull();
      expect(last.quickReplies).toEqual([]);
      expect(last.summary).toBeTruthy();
    },
  );

  it('writes the derja conversation in the corrected style, in Latin letters', () => {
    const [{ turns }] = MULTI_TURN_EXAMPLES;
    const text = JSON.stringify(turns);

    expect(turns[0].reply.reply).toMatch(/^Fhemtek/);
    expect(turns[2].reply.reply).toMatch(/a3mel l 7ajz/);
    expect(text).not.toMatch(/Mafhoum|inti tconfirmi|3ayet/);
    expect(/[؀-ۿ]/.test(text)).toBe(false);
  });

  it('has a conversation in derja in Arabic letters, all the way, in the corrected style', () => {
    const arabic = MULTI_TURN_EXAMPLES[2].turns;
    const text = JSON.stringify(arabic);

    expect(arabic[0].reply.reply).toMatch(/^فهمتك/);
    expect(arabic[2].reply.reply).toMatch(/اعمل الحجز/);
    expect(/[A-Za-z]/.test(arabic.map(({ reply }) => reply.reply).join(' '))).toBe(false);
    expect(text).toContain('الضو');
  });

  it('has a conversation where the client changes from French to derja in Arabic letters', () => {
    const [french, arabic] = MULTI_TURN_EXAMPLES[3].turns;

    expect(french.reply.language).toBe('fr');
    expect(/[؀-ۿ]/.test(french.user + french.reply.reply)).toBe(false);
    expect(arabic.reply.language).toBe('derja');
    expect(/[؀-ۿ]/.test(arabic.user)).toBe(true);
    expect(/[A-Za-z]/.test(arabic.reply.reply)).toBe(false);
  });

  it('puts the script rule first, and gives examples of derja in Arabic letters', () => {
    expect(SYSTEM_PROMPT.indexOf('FIRST RULE, ABOVE ALL OTHERS')).toBeGreaterThan(-1);
    expect(SYSTEM_PROMPT.indexOf('FIRST RULE')).toBeLessThan(SYSTEM_PROMPT.indexOf('Your job:'));
    expect(SYSTEM_PROMPT).toMatch(/language AND the script of the client's LAST message/);
    expect(SYSTEM_PROMPT).toMatch(/even when the earlier messages/);
    for (const user of ['عسلامة', 'لافابو يقطر']) {
      expect(
        FEW_SHOT_EXAMPLES.some((example) => example.user === user),
        user,
      ).toBe(true);
    }
  });

  it('lists the derja words to use at the top of the derja rules, in both scripts', () => {
    const start = SYSTEM_PROMPT.indexOf('DERJA WORDS');
    expect(start).toBeGreaterThan(-1);
    // Before the language rules, so before every other mention of derja.
    expect(start).toBeLessThan(SYSTEM_PROMPT.indexOf('LANGUAGE\n'));
    const section = SYSTEM_PROMPT.slice(start, SYSTEM_PROMPT.indexOf('LANGUAGE\n'));
    for (const word of [
      'ycharcher',
      'يشرشر',
      'mee',
      'ماي',
      'sabbela',
      'سبالة',
      'ml',
      'fl',
      'Sakker l mee ml sabbela',
      'fl koujina',
      'fl salle de bain',
      'fl toilette',
      'fi bit l ra7a',
      'بيت الراحة',
      'Fhemtek',
      'a3mel l 7ajz',
      'matmess',
      'o93ed',
      'kouba',
      'kweb',
      'dhaw',
      'climatiseur',
      'electromenager',
      'électroménager',
      'الإلكترومينجي',
    ]) {
      expect(section, word).toContain(word);
    }
    // The old words are named only as words to never use.
    for (const old of ['yetsarrab', 'fel matbakh', 'fel 7ammem', 'إكترومينجي']) {
      expect(section, old).toMatch(new RegExp('never "' + old));
    }
  });

  it('uses the chosen derja words, and none of the old ones, in every example', () => {
    const replies = [
      ...FEW_SHOT_EXAMPLES.map((example) => example.reply),
      ...MULTI_TURN_EXAMPLES.flatMap((example) => example.turns.map((turn) => turn.reply)),
    ];
    const texts = replies
      .filter((reply) => reply.language === 'derja')
      .flatMap((reply) => [reply.reply, reply.summary ?? '', ...(reply.quickReplies ?? [])]);
    for (const text of texts) {
      expect(text).not.toMatch(/yetsarrab|\bel ma\b|\bl ma\b|\bmel\b|matbakh|7amam|7ammem/i);
    }
    const all = texts.join('\n');
    for (const word of [
      'ycharcher',
      'sabbela',
      'l mee',
      'ml sabbela',
      'Fl koujina',
      'Fl salle de bain',
    ]) {
      expect(all, word).toContain(word);
    }
  });

  it('gives the four Arabic-letter trade chips of Malek to the greeting example', () => {
    const greeting = FEW_SHOT_EXAMPLES.find((example) => example.user === 'عسلامة');
    expect(greeting?.reply.quickReplies).toEqual([
      'نستحق البلومبي',
      'اليكتريسيان',
      'صلاح كليماتيزور',
      'صلاح الكوب',
    ]);
  });

  it('answers in the script of the client, quick replies included, in every example', () => {
    const arabicScript = (text: string) => /[؀-ۿ]/.test(text);
    const all = [...FEW_SHOT_EXAMPLES, ...MULTI_TURN_EXAMPLES.flatMap(({ turns }) => turns)];

    for (const { user, reply } of all) {
      for (const text of [...(reply.quickReplies ?? []), reply.summary].filter(
        Boolean,
      ) as string[]) {
        expect(arabicScript(text), `${user} -> ${text}`).toBe(arabicScript(user));
      }
    }
  });

  it('shows the conversations in the prompt, as the exact JSON', () => {
    for (const { turns } of MULTI_TURN_EXAMPLES) {
      for (const { user, reply } of turns) {
        const shown = {
          ...reply,
          quickReplies: reply.quickReplies ?? [],
          summary: reply.summary ?? null,
        };
        expect(SYSTEM_PROMPT).toContain(`Client: ${user}`);
        expect(SYSTEM_PROMPT).toContain(JSON.stringify(shown));
      }
    }
  });

  it('keeps every quick reply and every summary within the limits', () => {
    const all = [...FEW_SHOT_EXAMPLES, ...MULTI_TURN_EXAMPLES.flatMap(({ turns }) => turns)];

    for (const { reply } of all) {
      expect(reply.quickReplies?.length ?? 0).toBeLessThanOrEqual(4);
      for (const text of reply.quickReplies ?? []) expect(text.length).toBeLessThanOrEqual(30);
      expect(reply.summary?.length ?? 0).toBeLessThanOrEqual(120);
      // Only a question has quick replies, only a request for providers has a summary.
      if (reply.action !== 'ask_more') expect(reply.quickReplies ?? []).toEqual([]);
      if (reply.action !== 'suggest_providers' && reply.action !== 'open_booking') {
        expect(reply.summary ?? null).toBeNull();
      }
    }
  });
});
