import { describe, expect, it } from 'vitest';

import { CATEGORY_KEYWORDS, type KeywordGroup } from '../../lib/chatbot/categories';
import { detectScript, keywordFallback, type Script } from '../../lib/chatbot/fallback';
import { CATEGORY_SLUGS, chatReplySchema } from '../../lib/chatbot/types';

const ARABIC = /[؀-ۿ]/;
const LANGUAGE_OF: Record<Script, string> = {
  fr: 'fr',
  en: 'en',
  ar: 'ar',
  derjaAr: 'derja',
  derjaLatin: 'derja',
};

// One message per danger and per way of writing (docs/chatbot.md, "Fallback"). `script` is the way the
// reply must be written.
const EMERGENCIES: { message: string; kind: string; script: Script; hurt?: boolean }[] = [
  { message: 'Il y a une odeur de gaz dans la cuisine', kind: 'gas', script: 'fr' },
  { message: 'I can smell gas in my kitchen, what should I do?', kind: 'gas', script: 'en' },
  { message: 'رائحة غاز في المطبخ', kind: 'gas', script: 'ar' },
  { message: 'فما ريحة غاز في الكوزينة', kind: 'gas', script: 'derjaAr' },
  { message: 'ri7et gaz fel cuisine', kind: 'gas', script: 'derjaLatin' },
  { message: 'Au secours, un incendie dans mon immeuble', kind: 'fire', script: 'fr' },
  { message: 'My kitchen is on fire', kind: 'fire', script: 'en' },
  { message: 'حريق في العمارة', kind: 'fire', script: 'ar' },
  { message: 'فما نار في الدار توا', kind: 'fire', script: 'derjaAr' },
  { message: '3andi nar fel dar', kind: 'fire', script: 'derjaLatin' },
  { message: 'Des étincelles sortent de la prise', kind: 'electric', script: 'fr' },
  { message: 'The socket is sparking', kind: 'electric', script: 'en' },
  { message: 'شرارة تخرج من المأخذ', kind: 'electric', script: 'ar' },
  { message: 'فما شرارة من الفيشة، ضو شرر', kind: 'electric', script: 'derjaAr' },
  { message: 'el prise 3andha chrara', kind: 'electric', script: 'derjaLatin' },
  {
    message: "J'ai pris le courant en changeant une ampoule",
    kind: 'electric',
    script: 'fr',
    hurt: true,
  },
  {
    message: 'I got an electric shock from the toaster',
    kind: 'electric',
    script: 'en',
    hurt: true,
  },
  { message: 'صعقة كهربائية في الحمام', kind: 'electric', script: 'ar', hurt: true },
  { message: 'تكهربت وأنا نبدل الضو', kind: 'electric', script: 'derjaAr', hurt: true },
  { message: 'tkahrabt fel 7amam', kind: 'electric', script: 'derjaLatin', hurt: true },
  { message: 'ri7et gaz w wa7ed mjar7 fel dar', kind: 'gas', script: 'derjaLatin', hurt: true },
  { message: 'Un incendie et mon père est blessé', kind: 'fire', script: 'fr', hurt: true },
];

const HURT_ONLY: { message: string; script: Script }[] = [
  { message: 'mon voisin est blessé et inconscient', script: 'fr' },
  { message: 'someone is hurt and unconscious', script: 'en' },
  { message: 'فما واحد مصاب في العمارة', script: 'derjaAr' },
  { message: 'wa7ed mjar7 fel dar', script: 'derjaLatin' },
];

describe('keywordFallback: an emergency comes first', () => {
  it.each(EMERGENCIES)('"$message" is a $kind emergency in $script', (entry) => {
    const answer = keywordFallback(entry.message);

    expect(answer.urgency).toBe('urgent');
    expect(answer.category).toBeNull();
    expect(answer.action).toBe('answer');
    expect(answer.language).toBe(LANGUAGE_OF[entry.script]);
    expect(answer.safety).toBe('ok');
    // A shock in derja has its own text (corrected by a native speaker): it gives the SAMU 190 only.
    const derjaShock =
      entry.kind === 'electric' &&
      entry.hurt === true &&
      (entry.script === 'derjaAr' || entry.script === 'derjaLatin');
    expect(answer.reply.includes('198')).toBe(!derjaShock);
    // 190 (the SAMU) only when somebody is hurt.
    expect(answer.reply.includes('190')).toBe(entry.hurt === true);
    // The reply is in the script of the client.
    expect(ARABIC.test(answer.reply)).toBe(entry.script === 'ar' || entry.script === 'derjaAr');
  });

  it.each(HURT_ONLY)('"$message": somebody is hurt, the SAMU 190 first', (entry) => {
    const answer = keywordFallback(entry.message);

    expect(answer.urgency).toBe('urgent');
    expect(answer.category).toBeNull();
    expect(answer.action).toBe('answer');
    expect(answer.language).toBe(LANGUAGE_OF[entry.script]);
    expect(answer.reply).toContain('190');
    expect(answer.reply.indexOf('190')).toBeLessThan(answer.reply.indexOf('198'));
  });

  it('gives a different advice for gas, for fire and for electricity', () => {
    const gas = keywordFallback('odeur de gaz').reply;
    const fire = keywordFallback('incendie').reply;
    const electric = keywordFallback('étincelles').reply;

    expect(new Set([gas, fire, electric]).size).toBe(3);
    expect(gas).toMatch(/fenêtres/);
    expect(gas).toMatch(/gaz/);
    expect(fire).toMatch(/ascenseur/);
    expect(electric).toMatch(/disjoncteur/);
  });

  it('uses the corrected derja texts in Arabic script, word for word', () => {
    const reply = (message: string) => keywordFallback(message).reply;
    const hurt = ' كان فمّا شكون مجروح، كلّم زادة السامو على 190.';

    expect(reply('فما ريحة غاز في الكوزينة')).toBe(
      'حلّ الشبابك، ما تشعّل شي وما تمسّ حتى بريزة. سكّر روبيني الغاز كان تنجّم، اخرج من الدار وكلّم الحماية المدنية على 198.',
    );
    expect(reply('فما نار في الدار توا')).toBe(
      'اخرج من الدار توّا وابعد على النار. كلّم الحماية المدنية على 198 وما ترجعش للدار قبل ما يجيو.',
    );
    expect(reply('فما شرارة من الفيشة، ضو شرر')).toBe(
      'وقّف الضو من الديزجونكتور وما تمسّ حتى شي. كان فمّا نار ولا دخان، اخرج وكلّم الحماية المدنية على 198.',
    );
    expect(reply('تكهربت وأنا نبدل الضو')).toBe(
      'ما تمسّوش كان الضو مازال. وقّف الضو من الديزجونكتور وكلّم السامو على 190 توّا.',
    );
    expect(reply('فما ريحة غاز وواحد مصاب').endsWith(hurt)).toBe(true);
    expect(reply('فما واحد مصاب في العمارة')).toBe(
      'كلّم السامو على 190 توّا واقعد مع الشخص. كان الخطر مازال (غاز، نار، ضو)، ابعد وكلّم زادة الحماية المدنية على 198.',
    );
    expect(reply('الضو يقطع كل شوية في الدار')).toBe(
      'فهمتك، عندك مشكل في الضو. هذوما الإلكتريسيانات القراب ليك، اختار واحد و ريزرفي.',
    );
    expect(reply('شنوة المشكل')).toBe(
      'شنوّة المشكل بالضبط؟ مثلاً: فويت ماء، ضو مقصوص، كليماتيزور، سرّورة…',
    );
  });

  it('names the trades as the native speaker wrote them', () => {
    expect(keywordFallback('لدي مشكلة في الكهرباء').reply).toMatch(/^فهمت، الأمر يتعلق بالكهرباء./);
    expect(keywordFallback('el clim ma tkhdemch').reply).toContain('fl climatiseur.');
    expect(keywordFallback('n7eb sebagha lel dar').reply).toContain('t7eb tedhen l dar.');
    expect(keywordFallback('el ghassala ma tkhdemch').reply).toContain('fl electromenager');
    // The locksmith: "kouba" in the sentence, "salle7in l kweb" in the list of who is shown.
    for (const message of [
      '3andi mochkla fl kouba',
      '3andi mochkla fi kweb',
      'n7eb salle7 l kouba',
    ]) {
      const answer = keywordFallback(message);
      expect(answer.category, message).toBe('locksmith');
      expect(answer.reply, message).toContain('fl kouba.');
      expect(answer.reply, message).toContain('Hethom salle7in l kweb elli 9rab lik');
    }
    expect(keywordFallback('الكليماتيزور ما يبردش').reply).toContain('في الكليماتيزور');
    expect(keywordFallback('ri7et gaz w wa7ed mjar7').reply).toMatch(
      /Ken famma wa7ed mjar7, kallem zeda l SAMU 3al 190.$/,
    );
    expect(keywordFallback('wa7ed mjar7 fel dar').reply).toContain('w o93ed m3a l chakhs');
  });

  it('uses the corrected derja texts, word for word', () => {
    expect(keywordFallback('ri7et gaz fel cuisine').reply).toBe(
      '7ell chbebek, ma tcha3el chay w matmess 7atta interrupteur. Sakker robinet l gaz ken tnajjem, okhrej ml dar w kallem l Protection Civile 3al 198.',
    );
    expect(keywordFallback('3andi nar fel dar').reply).toBe(
      'Okhrej ml dar tawa w eb3ed 3al nar. Kallem l Protection Civile 3al 198 w matarja3ch lel dar 9bal ma yjiw.',
    );
    expect(keywordFallback('3andi d5an fel dar').reply).toMatch(/^Okhrej ml dar tawa/);
    expect(keywordFallback('el prise 3andha chrara').reply).toBe(
      'Wa9ef l dhaw ml disjoncteur w matmess 7atta chay. Ken famma nar wala d5an, okhrej w kallem l Protection Civile 3al 198.',
    );
    expect(keywordFallback('tkahrabt fel 7amam').reply).toBe(
      'Matmessouch ken l dhaw mazel. Wa9ef l dhaw ml disjoncteur w kallem l SAMU 3al 190 tawa.',
    );
    expect(keywordFallback('3andi mochkla fel kahraba').reply).toBe(
      'Fhemtek, 3andek mochkla fl dhaw. Hethom el electriciens elli 9rab lik, akhtar we7ed w reservi.',
    );
    expect(keywordFallback('3andi mochkla fel dar').reply).toBe(
      'Chnowa l mochkla bedhabt? Mathalan: fuite mta3 mee, dhaw ma9sous, clim, kouba…',
    );
  });

  it('answers an emergency BEFORE it looks for a trade, even when the message names one', () => {
    // "fuite" is a plumbing word, "prise" an electricity word: the danger wins.
    const gas = keywordFallback('fuite de gaz près de la prise');
    expect(gas.category).toBeNull();
    expect(gas.action).toBe('answer');
    expect(gas.urgency).toBe('urgent');

    const spark = keywordFallback('3andi chrara fel prise, kahraba');
    expect(spark.category).toBeNull();
    expect(spark.urgency).toBe('urgent');

    expect(keywordFallback('the pipe is leaking and there is a gas smell').category).toBeNull();
  });

  it('puts gas before fire when both are in the message', () => {
    expect(keywordFallback('ri7et gaz w nar').reply).toMatch(/gaz/);
  });

  it('never suggests providers in an emergency', () => {
    for (const { message } of EMERGENCIES) {
      expect(keywordFallback(message).action, message).not.toBe('suggest_providers');
    }
  });
});

describe('keywordFallback: the category of the message, in every language', () => {
  it.each([
    ["Il y a une fuite sous l'évier", 'plumbing', 'fr', 'fr'],
    ['My tap is leaking', 'plumbing', 'en', 'en'],
    ['عندي مشكل في الحنفية', 'plumbing', 'derja', 'derjaAr'],
    // "عندي" alone is standard Arabic too: without a derja word the reply is standard Arabic.
    ['عندي تسرب في الحنفية', 'plumbing', 'ar', 'ar'],
    ['الحنفية فيها تسرب', 'plumbing', 'ar', 'ar'],
    ['3andi mochkla fel kahraba', 'electricity', 'derja', 'derjaLatin'],
    ['الضو يقطع كل شوية في الدار', 'electricity', 'derja', 'derjaAr'],
    ['The light bulb and the socket are broken', 'electricity', 'en', 'en'],
    ['Le climatiseur ne refroidit plus', 'ac-repair', 'fr', 'fr'],
    ['المكيف لا يعمل', 'ac-repair', 'ar', 'ar'],
    ['el clim ma tkhdemch', 'ac-repair', 'derja', 'derjaLatin'],
    ['Je cherche un menuisier pour un placard', 'carpentry', 'fr', 'fr'],
    ['I need a painter for my living room', 'painting', 'en', 'en'],
    ['Je cherche une femme de ménage', 'cleaning', 'fr', 'fr'],
    ['La serrure de ma porte est bloquée', 'locksmith', 'fr', 'fr'],
    ['I am locked out, I lost my keys', 'locksmith', 'en', 'en'],
    ['el ghassala ma tkhdemch', 'appliances', 'derja', 'derjaLatin'],
    ['Mon frigo ne fait plus de froid', 'appliances', 'fr', 'fr'],
  ] as const)('"%s" is %s, answered in %s (%s)', (message, category, language, script) => {
    const answer = keywordFallback(message);

    expect(answer.category).toBe(category);
    expect(answer.action).toBe('suggest_providers');
    expect(answer.urgency).toBe('normal');
    expect(answer.language).toBe(language);
    expect(answer.safety).toBe('ok');
    expect(detectScript(message)).toBe(script);
    expect(ARABIC.test(answer.reply)).toBe(script === 'ar' || script === 'derjaAr');
  });

  it('answers derja mixed with French in derja, not in French', () => {
    const answer = keywordFallback('3andi fuite sous l’évier w el ma ytalla3 partout');

    expect(answer.category).toBe('plumbing');
    expect(answer.language).toBe('derja');
    expect(answer.reply).toMatch(/Fhemtek/);
    expect(ARABIC.test(answer.reply)).toBe(false);
  });

  it('names the trade of the category in the reply', () => {
    expect(keywordFallback('fuite sous l’évier').reply).toContain('plomberie');
    expect(keywordFallback('my tap is leaking').reply).toContain('plumbing');
    expect(keywordFallback('3andi mochkla fel kahraba').reply).toContain('fl dhaw');
    expect(keywordFallback('المكيف لا يعمل').reply).toContain('المكيفات');
  });

  it('asks the client to choose a provider and never names one, a price or a time', () => {
    for (const message of [
      'fuite sous l’évier',
      'my tap is leaking',
      '3andi mochkla fel kahraba',
    ]) {
      const { reply } = keywordFallback(message);
      // (derja in Latin letters has digits for letters: "3andek", "9rab", so digits are not a sign.)
      expect(reply).not.toMatch(/\bDT\b|dinar|\d{1,2}[:h]\d{2}/i);
    }
  });

  it.each(CATEGORY_SLUGS)('finds %s from the first keyword of every language group', (slug) => {
    const groups: KeywordGroup[] = ['fr', 'en', 'ar', 'derjaAr', 'derjaLatin'];
    for (const group of groups) {
      const keyword = CATEGORY_KEYWORDS[slug][group][0];
      const answer = keywordFallback(`${keyword}`);
      expect(answer.category, `${slug} / ${group} / ${keyword}`).toBe(slug);
      expect(answer.action).toBe('suggest_providers');
    }
  });
});

describe('keywordFallback: no category means ask_more', () => {
  it.each([
    ['bonjour', 'fr', 'fr'],
    ['Bonsoir, j’ai un problème chez moi', 'fr', 'fr'],
    ['Hello, I need some help please', 'en', 'en'],
    ['مرحبا', 'ar', 'ar'],
    ['سلام، شنوة الأحوال؟', 'derja', 'derjaAr'],
    ['aaslema, chnowa el 7al ?', 'derja', 'derjaLatin'],
    ['3andi mochkla fel dar', 'derja', 'derjaLatin'],
  ] as const)('"%s" asks for more, in %s (%s)', (message, language, script) => {
    const answer = keywordFallback(message);

    expect(answer.action).toBe('ask_more');
    expect(answer.category).toBeNull();
    expect(answer.urgency).toBe('normal');
    expect(answer.language).toBe(language);
    expect(answer.safety).toBe('ok');
    expect(ARABIC.test(answer.reply)).toBe(script === 'ar' || script === 'derjaAr');
  });

  it('asks "Chnowa l mochkla bedhabt?" to a client who writes derja in Latin letters', () => {
    expect(keywordFallback('3andi mochkla fel dar').reply).toMatch(/^Chnowa l mochkla bedhabt\?/);
  });

  it('asks again when two trades are equally likely, instead of guessing', () => {
    // one plumbing word and one electricity word
    const answer = keywordFallback('robinet et prise');

    expect(answer.action).toBe('ask_more');
    expect(answer.category).toBeNull();
  });
});

describe('keywordFallback: a gas stove is not a gas leak', () => {
  it('suggests the appliance trade, with no emergency', () => {
    const answer = keywordFallback('ma cuisinière à gaz ne s’allume pas');

    expect(answer.urgency).toBe('normal');
    expect(answer.category).toBe('appliances');
    expect(answer.action).toBe('suggest_providers');
  });
});

describe('keywordFallback: every reply is valid', () => {
  const messages = [
    ...EMERGENCIES.map((entry) => entry.message),
    ...HURT_ONLY.map((entry) => entry.message),
    'fuite sous l’évier',
    'my tap is leaking',
    'bonjour',
    'مرحبا',
    'شنوة',
    '3andi mochkla fel kahraba',
  ];

  it.each(messages)('"%s"', (message) => {
    const answer = keywordFallback(message);

    // Valid for the same schema as the answer of a model, so the route can treat it the same way.
    expect(chatReplySchema.parse(answer)).toEqual(answer);
    expect(answer.reply.length).toBeGreaterThan(0);
    expect(answer.reply.length).toBeLessThanOrEqual(600);
    expect(answer.reply).toBe(answer.reply.trim());
    expect(answer.reply).not.toMatch(/[^\s@]+@[^\s@]+\.[^\s@]+/);
  });

  it('is never flagged: safety is always ok, whatever the message says', () => {
    for (const message of [...messages, 'inti ghabi w nekes', 'chkoun rbe7 el match?']) {
      expect(keywordFallback(message).safety, message).toBe('ok');
    }
  });

  it('is the same for the same message, and does not depend on the case', () => {
    expect(keywordFallback('RI7ET GAZ')).toEqual(keywordFallback('ri7et gaz'));
    expect(keywordFallback('bonjour')).toEqual(keywordFallback('bonjour'));
  });

  it('has a reply for every category in every script (typed on the seed categories)', () => {
    const answers = new Set<string>();
    for (const message of [
      'fuite sous l’évier',
      'my tap is leaking',
      'عندي تسرب في الحنفية',
      '3andi fuite w mochkla',
    ]) {
      answers.add(keywordFallback(message).reply);
    }
    expect(answers.size).toBe(4);
  });
});

describe('detectScript', () => {
  it.each([
    ['bonjour', 'fr'],
    ['Je voudrais un plombier pour demain', 'fr'],
    ['fuite d’eau sous l’évier', 'fr'],
    ['2 prises ne marchent pas', 'fr'],
    ['hello', 'en'],
    ['My tap is leaking and I need help', 'en'],
    ['the 2nd floor socket is broken', 'en'],
    ['I paid 50dt for a 3m cable', 'en'],
    ['3andi mochkla fel kahraba', 'derjaLatin'],
    ['ri7et gaz fel cuisine', 'derjaLatin'],
    ['el clim ma tkhdemch', 'derjaLatin'],
    ['9fal el beb m3tal', 'derjaLatin'],
    ['wallah chnowa na3mel', 'derjaLatin'],
    ['3andi fuite sous l’évier w el ma ytalla3 partout', 'derjaLatin'],
    ['مرحبا بكم', 'ar'],
    ['أحتاج إلى سباك لإصلاح الحنفية', 'ar'],
    ['الضو يقطع كل شوية في الدار', 'derjaAr'],
    ['شنوة المشكل', 'derjaAr'],
    ['المكيف في غرفتي ما يبردش', 'derjaAr'],
    ['', 'fr'],
    // The five messages of the language bug on the phone.
    ["Fuite d'eau sous l'evier", 'fr'],
    ['عندي مشكل فل لافابو', 'derjaAr'],
    ['3andi mochkla fel robinet', 'derjaLatin'],
    ['my sink is leaking', 'en'],
    ['عندي تسرب ماء تحت الحوض', 'ar'],
  ] as const)('"%s" is %s', (message, script) => {
    expect(detectScript(message)).toBe(script);
  });
});

// The same five messages through the whole fallback: the reply has the language, the script and the
// template of the client's message (derja Arabic only when a derja word is there).
describe('keywordFallback: the five messages of the language bug', () => {
  const ARABIC_LETTERS = /[؀-ۿ]/;

  it.each([
    ["Fuite d'eau sous l'evier", 'fr', false, /^Compris, c’est pour la plomberie/],
    ['عندي مشكل فل لافابو', 'derja', true, /^شنوّة المشكل بالضبط/],
    ['3andi mochkla fel robinet', 'derja', false, /^Fhemtek, 3andek mochkla fl sabbela\./],
    ['my sink is leaking', 'en', false, /^Got it, this is about plumbing/],
    ['عندي تسرب ماء تحت الحوض', 'ar', true, /^فهمت، الأمر يتعلق بالسباكة/],
  ] as const)('"%s" → %s', (message, language, arabic, template) => {
    const answer = keywordFallback(message);

    expect(answer.language).toBe(language);
    expect(ARABIC_LETTERS.test(answer.reply)).toBe(arabic);
    expect(answer.reply).toMatch(template);
  });
});

// One message per case of the language rule: the reply is in the language AND the script of the message.
describe('keywordFallback: the reply has the language and the script of the message', () => {
  const ARABIC_LETTERS = /[؀-ۿ]/;
  const FRENCH_MARKER = /^(?:Compris|Pouvez-vous|Ouvrez|Sortez|Appelez)/;
  const ENGLISH_MARKER = /^(?:Got it|Can you|Open the|Get out|Call the)/;
  const DERJA_LATIN_MARKER = /^(?:Fhemtek|Chnowa|7ell|Okhrej|Wa9ef|Kallem)/;

  it.each([
    // [case, message, language, Arabic letters in the reply?, marker of the reply]
    ['derja, Arabic letters', 'عندي مشكل في الضو', 'derja', true, /فهمتك/],
    ['derja, Latin letters', '3andi mochkla fel kahraba', 'derja', false, DERJA_LATIN_MARKER],
    [
      'derja mixed with French, Latin letters',
      '3andi fuite sous l’évier w el ma ytalla3 partout',
      'derja',
      false,
      DERJA_LATIN_MARKER,
    ],
    ['French', 'J’ai une fuite d’eau', 'fr', false, FRENCH_MARKER],
    ['English', 'My AC is broken', 'en', false, ENGLISH_MARKER],
    ['standard Arabic', 'لدي مشكلة في الكهرباء', 'ar', true, /فهمت، الأمر يتعلق/],
    ['derja, Arabic letters, danger', 'فما ريحة غاز في الكوزينة', 'derja', true, /كلّم/],
    ['derja, Latin letters, danger', 'ri7et gaz fel cuisine', 'derja', false, DERJA_LATIN_MARKER],
    ['French, danger', 'Il y a une odeur de gaz', 'fr', false, FRENCH_MARKER],
    ['English, danger', 'There is a gas smell', 'en', false, ENGLISH_MARKER],
    ['standard Arabic, danger', 'رائحة غاز في المطبخ', 'ar', true, /افتح النوافذ/],
    ['French, no category', 'Bonjour', 'fr', false, FRENCH_MARKER],
    ['English, no category', 'Hello there', 'en', false, ENGLISH_MARKER],
    ['derja, Latin letters, no category', 'chnowa na3mel', 'derja', false, DERJA_LATIN_MARKER],
    ['derja, Arabic letters, no category', 'شنوة نعمل', 'derja', true, /شنوّة/],
    ['standard Arabic, no category', 'مرحبا أحتاج مساعدة', 'ar', true, /ما هي المشكلة/],
  ])('%s: "%s"', (_case, message, language, arabic, marker) => {
    const answer = keywordFallback(message as string);

    expect(answer.language).toBe(language);
    expect(ARABIC_LETTERS.test(answer.reply)).toBe(arabic);
    expect(answer.reply).toMatch(marker as RegExp);
  });
});

describe('keywordFallback: the question has quick replies of the main trades', () => {
  it.each([
    ['fr', 'Bonjour'],
    ['en', 'Hello there'],
    ['ar', 'مرحبا أحتاج مساعدة'],
    ['derjaAr', 'شنوة نعمل'],
    ['derjaLatin', 'chnowa na3mel'],
  ])('%s: 4 chips, 30 characters at most, in the script of the client', (_script, message) => {
    const answer = keywordFallback(message);
    const arabic = /[؀-ۿ]/;

    expect(answer.action).toBe('ask_more');
    expect(answer.quickReplies).toHaveLength(4);
    for (const chip of answer.quickReplies ?? []) {
      expect(chip.length).toBeLessThanOrEqual(30);
      expect(arabic.test(chip), chip).toBe(arabic.test(message));
    }
    expect(answer.summary).toBeNull();
  });

  it('uses the four chips chosen by Malek in derja with Arabic letters, word for word', () => {
    expect(keywordFallback('شنوة نعمل').quickReplies).toEqual([
      'عندي مشكل فل ماء',
      'اليكتريسيان',
      'صلاح كليماتيزور',
      'صلاح الكوب',
    ]);
  });

  it('finds the trade from each Arabic-letter keyword of the chips, alone', () => {
    expect(keywordFallback('البلومبي').category).toBe('plumbing');
    expect(keywordFallback('اليكتريسيان').category).toBe('electricity');
    expect(keywordFallback('كليماتيزور').category).toBe('ac-repair');
    expect(keywordFallback('الكوب').category).toBe('locksmith');
  });

  it.each(['Bonjour', 'Hello there', 'مرحبا أحتاج مساعدة', 'شنوة نعمل', 'chnowa na3mel'])(
    'tapping a chip of "%s" finds the trade it names, in the same language',
    (message) => {
      const { quickReplies } = keywordFallback(message);
      const trades = (quickReplies ?? []).map((chip) => {
        const answer = keywordFallback(chip);
        expect(answer.action, chip).toBe('suggest_providers');
        expect(answer.language, chip).toBe(keywordFallback(message).language);
        return answer.category;
      });

      expect(trades).toEqual(['plumbing', 'electricity', 'ac-repair', 'locksmith']);
    },
  );

  it('asks nothing in an emergency, and gives no chip and no summary', () => {
    for (const message of [
      'ri7et gaz fel cuisine',
      'odeur de gaz',
      'فما نار في الدار',
      'tkahrabt',
    ]) {
      const answer = keywordFallback(message);

      expect(answer.action).toBe('answer');
      expect(answer.quickReplies ?? []).toEqual([]);
      expect(answer.summary ?? null).toBeNull();
      expect(answer.reply).not.toContain('?');
    }
  });

  it('gives no chip when it suggests providers', () => {
    const answer = keywordFallback('3andi mochkla fel kahraba');

    expect(answer.action).toBe('suggest_providers');
    expect(answer.quickReplies ?? []).toEqual([]);
  });
});

// The conversation: a message that names no trade keeps the trade of the previous message of the client.
describe('keywordFallback: the trade of the previous message', () => {
  it('keeps plumbing for "Fl koujina" after "3andi mochkla fl sabbela"', () => {
    const answer = keywordFallback('Fl koujina', '3andi mochkla fl sabbela');

    expect(answer.action).toBe('suggest_providers');
    expect(answer.category).toBe('plumbing');
    expect(answer.language).toBe('derja');
    expect(answer.reply).toMatch(/^Fhemtek, 3andek mochkla fl sabbela\./);
  });

  it('keeps the trade for an answer to a question such as "Ycharcher barcha"', () => {
    const answer = keywordFallback('L mee fayedh barcha', '3andi mochkla fl dhaw');

    // The new message names plumbing itself, so it wins over the electricity of the message before.
    expect(answer.category).toBe('plumbing');
  });

  it('lets a new message with its own trade win', () => {
    const answer = keywordFallback('3andi mochkla fl dhaw', '3andi mochkla fl mee');

    expect(answer.category).toBe('electricity');
  });

  it('does not bring the old trade back for a greeting or a thanks', () => {
    for (const greeting of ['Bonjour', 'Merci', 'عسلامة', 'Hello']) {
      const answer = keywordFallback(greeting, '3andi mochkla fl mee');
      expect(answer.action, greeting).toBe('ask_more');
      expect(answer.category, greeting).toBeNull();
    }
  });

  it('asks what the problem is when neither message names a trade', () => {
    expect(keywordFallback('Fl koujina', 'chnowa na3mel').action).toBe('ask_more');
    expect(keywordFallback('Fl koujina').action).toBe('ask_more');
  });

  it('writes the reply in the script of the NEW message', () => {
    const answer = keywordFallback('فل الكوجينة', '3andi mochkla fl mee');

    expect(answer.category).toBe('plumbing');
    expect(ARABIC.test(answer.reply)).toBe(true);
  });

  it('does not look at the previous message for a danger', () => {
    const answer = keywordFallback('Fl koujina', 'famma ri7et gaz fel dar');

    expect(answer.urgency).toBe('normal');
  });
});

// The wording chosen by Malek.
describe('keywordFallback: the derja wording', () => {
  it('says "fl mee" for a plumbing problem, in both scripts, and "3andek" / "عندك" in the reply', () => {
    expect(keywordFallback('3andi mochkla fl mee').reply).toMatch(
      /^Fhemtek, 3andek mochkla fl mee\. /,
    );
    expect(keywordFallback('عندي مشكل فل ماء').reply).toMatch(/^فهمتك، عندك مشكل فل ماء\. /);
  });

  it('says "sabbela" / "سبّالة" for the tap, the sink and the drain only', () => {
    expect(keywordFallback('3andi mochkla: l sabbela mtblokia').reply).toMatch(/fl sabbela\./);
    expect(keywordFallback('3andi mochkla fl robinet').reply).toMatch(/fl sabbela\./);
    expect(keywordFallback('عندي مشكل: السبّالة مبلوكية').reply).toMatch(/فل سبّالة\./);
    expect(keywordFallback('l mee ma7abch yahbt').reply).toMatch(/fl mee\./);
  });

  it.each([
    ['mee', 'plumbing'],
    ['ماء', 'plumbing'],
    ['ماي', 'plumbing'],
    ['l mee fayedh', 'plumbing'],
    ['الماء فايض', 'plumbing'],
    ['y9atter', 'plumbing'],
    ['الماء يقطر', 'plumbing'],
    ['l sabbela mtblokia', 'plumbing'],
    ['السبّالة مبلوكية', 'plumbing'],
    ['l mee ma7abch yahbt', 'plumbing'],
    ['الماء ما حبش يهبط', 'plumbing'],
    ['ycharcher', 'plumbing'],
    ['يشرشر', 'plumbing'],
    ['yetna9a9', 'plumbing'],
  ])('finds the trade of "%s"', (message, category) => {
    expect(keywordFallback(message).category).toBe(category);
  });

  it('names no person as the place of a problem: no "fl plombier" or "فل بلومبي" anywhere', () => {
    const messages = [
      '3andi mochkla fl mee',
      '3andi mochkla fl dhaw',
      '3andi mochkla fl climatiseur',
      '3andi mochkla fl 9fal',
      '3andi mochkla fl najjar',
      '3andi mochkla fl dohn',
      '3andi mochkla fl nadhafa',
      '3andi mochkla fl frigo',
      'عندي مشكل فل ماء',
      'عندي مشكل فل ضو',
      'عندي مشكل فل كليماتيزور',
      'عندي مشكل فل نجارة',
      'Bonjour',
      'chnowa na3mel',
      'شنوة نعمل',
    ];
    for (const message of messages) {
      const answer = keywordFallback(message);
      const texts = [answer.reply, ...(answer.quickReplies ?? [])];
      for (const text of texts) {
        expect(text, message).not.toMatch(/fl plombier|فل بلومبي|فل البلومبي|في البلومبي/i);
        expect(text, message).not.toMatch(/fl (?:najjar|femme de menage)/i);
      }
    }
  });

  it('uses "3andek" / "عندك" in the replies of the bot and "3andi" / "عندي" only in the chips', () => {
    for (const message of [
      '3andi mochkla fl mee',
      'عندي مشكل فل ماء',
      'chnowa na3mel',
      'شنوة نعمل',
    ]) {
      const answer = keywordFallback(message);
      expect(answer.reply, message).not.toMatch(/3andi\b|عندي/);
    }
    expect(keywordFallback('chnowa na3mel').quickReplies).toContain('3andi mochkla fl mee');
    expect(keywordFallback('شنوة نعمل').quickReplies).toContain('عندي مشكل فل ماء');
  });

  it('names what the client mentioned, not the trade, with the closing of Malek', () => {
    expect(keywordFallback('3andi mochkla fl mee').reply).toBe(
      'Fhemtek, 3andek mochkla fl mee. Hethom el plombiers elli 9rab lik, akhtar we7ed w reservi.',
    );
    expect(keywordFallback('3andi mochkla fl chobbek w dolab').reply).toMatch(
      /^Fhemtek, 3andek mochkla fl chobbek\. Hethom el najjara elli 9rab lik, akhtar we7ed w reservi\.$/,
    );
    expect(keywordFallback('dolab 3andi mochkla fl lou7').reply).toMatch(/fl dolab\./);
    expect(keywordFallback('3andi mochkla fl chobbek').reply).toMatch(/fl chobbek\./);
    expect(keywordFallback('3andi mochkla fl lou7').reply).toMatch(/fl lou7\./);
    expect(keywordFallback('3andi mochkla fl nejjara').reply).toMatch(/fl nejjara\./);
    expect(keywordFallback('3andi mochkla fl nadhafa').reply).toBe(
      'Fhemtek, t7eb tnadhef l dar. Hethom elli ynadhfou 9rab lik, akhtar we7ed w reservi.',
    );
  });

  it('names the repairers and painters as Malek wrote them, never "techniciens"', () => {
    const reply = (message: string) => keywordFallback(message).reply;

    expect(reply('3andi mochkla fl climatiseur')).toBe(
      'Fhemtek, 3andek mochkla fl climatiseur. Hethom salle7in l climatiseur elli 9rab lik, akhtar we7ed w reservi.',
    );
    expect(reply('الكليماتيزور ما يبردش')).toContain(
      'هذوما صلّاحين الكليماتيزور القراب ليك، اختار واحد و ريزرفي.',
    );
    expect(reply('3andi mochkla fl frigo')).toContain('Hethom salle7in l frigidaire elli 9rab lik');
    expect(reply('el ghassala ma tkhdemch')).toContain('Hethom salle7in l machine elli 9rab lik');
    expect(reply('3andi mochkla fl electromenager')).toContain(
      'Hethom salle7in l electromenager elli 9rab lik',
    );
    expect(reply('الفريجيدار ما يبردش')).toContain('هذوما صلّاحين الفريجيدار القراب ليك');
    expect(reply('عندي مشكل فل إلكترومينجي')).toContain('هذوما صلّاحين الإلكترومينجي القراب ليك');
    expect(reply('3andi mochkla fl 9fal')).toContain('Hethom salle7in l kweb elli 9rab lik');
    expect(reply('عندي مشكل فل قفل')).toContain('هذوما صلّاحين الكوب القراب ليك');
    expect(reply('n7eb nedhen l salon')).toBe(
      'Fhemtek, t7eb tedhen l salon. Hethom el dahhena elli 9rab lik, akhtar we7ed w reservi.',
    );
    expect(reply('نحب ندهن الصالون')).toBe(
      'فهمتك، تحب تدهن الصالون. هذوما الدهّانة القراب ليك، اختار واحد و ريزرفي.',
    );
    for (const message of [
      '3andi mochkla fl climatiseur',
      '3andi mochkla fl frigo',
      '3andi mochkla fl 9fal',
      'n7eb nedhen l 7it',
      'عندي مشكل فل كليماتيزور',
      'عندي مشكل فل قفل',
    ]) {
      expect(reply(message), message).not.toMatch(/techniciens|تقنيين|tnasseb/);
    }
  });

  it('closes every derja suggestion with "akhtar we7ed w reservi" / "اختار واحد و ريزرفي"', () => {
    for (const message of [
      '3andi mochkla fl mee',
      '3andi mochkla fl dhaw',
      '3andi mochkla fl climatiseur',
      '3andi mochkla fl 9fal',
      '3andi mochkla fl dohn',
      '3andi mochkla fl frigo',
      '3andi mochkla fl nejjara',
      '3andi mochkla fl nadhafa',
    ]) {
      expect(keywordFallback(message).reply, message).toMatch(/, akhtar we7ed w reservi\.$/);
      expect(keywordFallback(message).reply, message).toMatch(/ elli (?:ynadhfou )?9rab lik/);
      expect(keywordFallback(message).reply, message).not.toMatch(/a3mel l 7ajz|ekhtar wa7ed/);
    }
    expect(keywordFallback('عندي مشكل فل نضافة').reply).toBe(
      'فهمتك، تحب تنظّف الدار. هذوما اللي ينظّفو القراب ليك، اختار واحد و ريزرفي.',
    );
    for (const message of ['عندي مشكل فل ماء', 'عندي مشكل فل ضو', 'عندي مشكل فل نضافة']) {
      expect(keywordFallback(message).reply, message).toMatch(/اختار واحد و ريزرفي\.$/);
      expect(keywordFallback(message).reply, message).not.toMatch(/اعمل الحجز/);
    }
  });
});
