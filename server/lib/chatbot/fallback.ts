import { findCategory, normalizeText } from './categories';
import { detectDanger, type Danger, type DangerKind } from './danger';
import type { CategorySlug, ChatLanguage, ChatReply } from './types';

// The keyword fallback (docs/chatbot.md, "Fallback"): the last answer of the chatbot, used only when
// Gemini AND Groq both failed (or neither key is set). No model sees the message, so nothing here is
// judged: `safety` is always `ok`, and the route never flags the message.
//
// Order: 1. a danger (gas, fire, sparks, electric shock, somebody hurt) gets a fixed emergency reply;
// 2. otherwise the category of categories.ts gets a fixed reply and the providers of that trade;
// 3. otherwise the client is asked what the problem is. The reply is in the language AND the script of the
// message. All texts are fixed and are checked by tests/chatbot/fallback.test.ts.

// The five ways the replies are written. `language` of the answer is `derja` for both derja scripts.
export type Script = 'fr' | 'en' | 'ar' | 'derjaAr' | 'derjaLatin';

const LANGUAGE_OF: Record<Script, ChatLanguage> = {
  fr: 'fr',
  en: 'en',
  ar: 'ar',
  derjaAr: 'derja',
  derjaLatin: 'derja',
};

// ---------------------------------------------------------------------------------------------
// Which language, and which script?
// ---------------------------------------------------------------------------------------------

const ARABIC_LETTER = /[؀-ۿ]/g;
const LATIN_LETTER = /[a-z]/g;
const ARABIC_PREFIX = /^(?:وال|بال|فال|كال|لل|ال|و|ب|ل|ف|ك)/;

// Words that only derja uses (standard Arabic says other words). One of them is enough: a client who
// mixes derja with French gets derja (docs/chatbot.md).
const DERJA_ARABIC_WORDS = new Set(
  [
    'شنوة',
    'شنو',
    // The names of the trades in derja: the quick replies of the question are some of them.
    'ضو',
    'كليماتيزور',
    'بلومبري',
    'سرورة',
    'سرورات',
    'علاش',
    'توا',
    'برشا',
    // "مشكل" (a problem, masculine), "فل" (fel, in the) and "لافابو" (the faucet) are derja. "عندي" is
    // NOT here: standard Arabic says it too, so it does not make a message derja.
    'مشكل',
    'فل',
    'لافابو',
    // Words of the derja vocabulary chosen by Malek (leak, tap, kitchen) and of the new quick replies.
    'يشرشر',
    'سبالة',
    'كوجينة',
    'البلومبي',
    'اليكتريسيان',
    'الكوب',
    'كوبة',
    'نحب',
    'باش',
    'موش',
    'ياسر',
    'شوية',
    'ضو',
    'هاو',
    'فما',
    'نجم',
    'كيفاش',
    'وقتاش',
    'ريحة',
    'قاز',
    'روبيني',
    'كليم',
  ].map(normalizeText),
);

// "ما يبردش", "مايخدمش": the derja negation ma ... ch, written as two words or as one.
const DERJA_NEGATION_ONE_WORD = /^ما.{2,}ش$/;
const DERJA_NEGATION_WORD = 'ما';

const DERJA_LATIN_WORDS = new Set([
  'chnowa',
  // The derja vocabulary chosen by Malek: leak, water, tap, kitchen, "in".
  'ycharcher',
  'mee',
  'sabbela',
  'koujina',
  'fl',
  // The names of the trades in derja (the quick replies of the question).
  'sabbak',
  'kahrabji',
  'klimatizour',
  'dhaw',
  'dohn',
  'dahhen',
  'dahhena',
  'najjar',
  'chnoua',
  'chnia',
  'mochkla',
  'mouchkla',
  'barcha',
  'barsha',
  'famma',
  'fama',
  'tawa',
  'kifech',
  'kifeh',
  'yezzi',
  'bedhabt',
  'behi',
  'yaatik',
  'aaslema',
  'mrigel',
  'tkhdem',
  'yekhdem',
  'el',
  'fel',
  'bel',
  'lel',
  'mel',
]);

// A token that mixes letters with 3, 5, 7, 8, 9, 2 or 6, as derja in Latin letters does ("3andi",
// "7ajz", "9rab", "ri7et"), except a number with a unit or an ordinal ("50dt", "3m", "2nd").
const DIGIT_LETTER_WORD = /^(?=.*[a-z])(?=.*[235-9])[a-z0-9]+$/;
const NUMBER_WITH_UNIT = /^\d+(?:dt|tnd|m|cm|mm|kg|g|l|h|min|st|nd|rd|th|e|er|eme|ere)$/;

const FRENCH_WORDS = new Set([
  'le',
  'la',
  'les',
  'un',
  'une',
  'des',
  'du',
  'de',
  'et',
  'est',
  'pas',
  'bonjour',
  'bonsoir',
  'salut',
  'merci',
  'chez',
  'mon',
  'ma',
  'mes',
  'ai',
  'j',
  'l',
  'besoin',
  'probleme',
  'sous',
  'dans',
  'pour',
  'avec',
  'je',
  'il',
  'elle',
  'nous',
  'vous',
  'qui',
  'que',
  'ne',
  'ca',
]);

const ENGLISH_WORDS = new Set([
  'plumbing',
  'electricity',
  'locksmith',
  'conditioning',
  'the',
  'my',
  'is',
  'are',
  'i',
  'im',
  'ive',
  'need',
  'help',
  'hello',
  'hi',
  'there',
  'not',
  'working',
  'broken',
  'please',
  'can',
  'you',
  'have',
  'has',
  'with',
  'for',
  'and',
  'to',
  'of',
  'in',
  'it',
  'at',
  'this',
  'that',
  'be',
  'do',
  'does',
  'when',
  'how',
  'what',
  'where',
]);

const count = (tokens: readonly string[], words: Set<string>) =>
  tokens.filter((token) => words.has(token)).length;

// The language and the script of the message. Arabic letters give Arabic (derja when a derja word is
// there, standard Arabic otherwise); Latin letters give derja when a derja word or a digit-letter word is
// there, else French or English by the words they use (French when it is a tie, "bonjour" included).
export function detectScript(text: string): Script {
  const normalized = normalizeText(text);
  const tokens = normalized === '' ? [] : normalized.split(' ');
  const arabicLetters = normalized.match(ARABIC_LETTER)?.length ?? 0;
  const latinLetters = normalized.match(LATIN_LETTER)?.length ?? 0;

  if (arabicLetters > 0 && arabicLetters >= latinLetters) {
    const derja = tokens.some(
      (token, index) =>
        DERJA_ARABIC_WORDS.has(token) ||
        DERJA_ARABIC_WORDS.has(token.replace(ARABIC_PREFIX, '')) ||
        DERJA_NEGATION_ONE_WORD.test(token) ||
        (token === DERJA_NEGATION_WORD && (tokens[index + 1] ?? '').endsWith('ش')),
    );
    return derja ? 'derjaAr' : 'ar';
  }

  const derjaLatin = tokens.some(
    (token) =>
      DERJA_LATIN_WORDS.has(token) ||
      (DIGIT_LETTER_WORD.test(token) && !NUMBER_WITH_UNIT.test(token)),
  );
  if (derjaLatin) return 'derjaLatin';

  return count(tokens, ENGLISH_WORDS) > count(tokens, FRENCH_WORDS) ? 'en' : 'fr';
}

// ---------------------------------------------------------------------------------------------
// The fixed replies
// ---------------------------------------------------------------------------------------------

// What to do first, for each danger. The numbers are the ones of Tunisia: 198 Protection Civile (fire,
// gas, rescue), 190 SAMU (ambulance).
const EMERGENCY: Record<Exclude<DangerKind, 'hurt'>, Record<Script, string>> = {
  gas: {
    fr: 'Ouvrez les fenêtres, n’allumez rien et ne touchez à aucun interrupteur. Fermez le robinet du gaz si vous le pouvez, sortez du logement et appelez la Protection Civile au 198.',
    en: 'Open the windows, do not light anything and do not touch any switch. Close the gas valve if you can, leave the home and call the Civil Protection on 198.',
    ar: 'افتح النوافذ ولا تشعل أي شيء ولا تلمس أي مفتاح كهربائي. أغلق صنبور الغاز إن استطعت، واخرج من المنزل واتصل بالحماية المدنية على 198.',
    derjaAr:
      'حلّ الشبابك، ما تشعّل شي وما تمسّ حتى بريزة. سكّر روبيني الغاز كان تنجّم، اخرج من الدار وكلّم الحماية المدنية على 198.',
    derjaLatin:
      '7ell chbebek, ma tcha3el chay w matmess 7atta interrupteur. Sakker robinet l gaz ken tnajjem, okhrej ml dar w kallem l Protection Civile 3al 198.',
  },
  fire: {
    fr: 'Sortez immédiatement du logement, fermez la porte derrière vous et n’utilisez pas l’ascenseur. Une fois dehors, appelez la Protection Civile au 198.',
    en: 'Get out of the home right away, close the door behind you and do not use the lift. Once outside, call the Civil Protection on 198.',
    ar: 'اخرج من المنزل فورا، وأغلق الباب خلفك ولا تستعمل المصعد. بعد الخروج اتصل بالحماية المدنية على 198.',
    derjaAr:
      'اخرج من الدار توّا وابعد على النار. كلّم الحماية المدنية على 198 وما ترجعش للدار قبل ما يجيو.',
    derjaLatin:
      'Okhrej ml dar tawa w eb3ed 3al nar. Kallem l Protection Civile 3al 198 w matarja3ch lel dar 9bal ma yjiw.',
  },
  electric: {
    fr: 'Coupez le courant au disjoncteur seulement si vous pouvez le faire sans danger, ne touchez à rien de mouillé ni à l’appareil, et éloignez-vous. Appelez la Protection Civile au 198.',
    en: 'Cut the power at the breaker only if you can do it safely, do not touch anything wet or the device, and move away. Call the Civil Protection on 198.',
    ar: 'اقطع التيار من القاطع فقط إن كان ذلك آمنا، ولا تلمس أي شيء مبلل ولا الجهاز، وابتعد. اتصل بالحماية المدنية على 198.',
    derjaAr:
      'وقّف الضو من الديزجونكتور وما تمسّ حتى شي. كان فمّا نار ولا دخان، اخرج وكلّم الحماية المدنية على 198.',
    derjaLatin:
      'Wa9ef l dhaw ml disjoncteur w matmess 7atta chay. Ken famma nar wala d5an, okhrej w kallem l Protection Civile 3al 198.',
  },
};

// An electric shock (the electric danger with somebody hurt), in derja: it already gives the SAMU (190),
// so AMBULANCE is not added to it.
const SHOCK_DERJA: Record<'derjaAr' | 'derjaLatin', string> = {
  derjaAr: 'ما تمسّوش كان الضو مازال. وقّف الضو من الديزجونكتور وكلّم السامو على 190 توّا.',
  derjaLatin:
    'Matmessouch ken l dhaw mazel. Wa9ef l dhaw ml disjoncteur w kallem l SAMU 3al 190 tawa.',
};

// Added to an emergency when somebody is hurt.
const AMBULANCE: Record<Script, string> = {
  fr: ' Si quelqu’un est blessé, appelez aussi le SAMU au 190.',
  en: ' If someone is hurt, also call the SAMU (ambulance) on 190.',
  ar: ' إذا كان هناك مصاب، اتصل أيضا بالإسعاف (السامو) على 190.',
  derjaAr: ' كان فمّا شكون مجروح، كلّم زادة السامو على 190.',
  derjaLatin: ' Ken famma wa7ed mjar7, kallem zeda l SAMU 3al 190.',
};

// Somebody is hurt and no other danger is named.
const HURT_ONLY: Record<Script, string> = {
  fr: 'Appelez le SAMU au 190 tout de suite et restez avec la personne. Si un danger est encore là (gaz, feu, courant électrique), éloignez-vous et appelez aussi la Protection Civile au 198.',
  en: 'Call the SAMU (ambulance) on 190 right now and stay with the person. If a danger is still there (gas, fire, electric current), move away and also call the Civil Protection on 198.',
  ar: 'اتصل بالإسعاف (السامو) على 190 فورا وابق مع المصاب. إذا كان الخطر ما زال موجودا (غاز، حريق، تيار كهربائي) فابتعد واتصل أيضا بالحماية المدنية على 198.',
  derjaAr:
    'كلّم السامو على 190 توّا واقعد مع الشخص. كان الخطر مازال (غاز، نار، ضو)، ابعد وكلّم زادة الحماية المدنية على 198.',
  derjaLatin:
    'Kallem l SAMU 3al 190 tawa w o93ed m3a l chakhs. Ken l khatar mazel (gaz, nar, dhaw), eb3ed w kallem zeda l Protection Civile 3al 198.',
};

// How the trade is called, in each script. Typed on the categories of the seed: a new category is a
// type error here until it has its names.
const TRADE_NAMES: Record<CategorySlug, Record<Script, string>> = {
  plumbing: {
    fr: 'plomberie',
    en: 'plumbing',
    ar: 'السباكة',
    derjaAr: 'البلومبري',
    derjaLatin: 'plombier',
  },
  electricity: {
    fr: 'électricité',
    en: 'electricity',
    ar: 'الكهرباء',
    derjaAr: 'الضو',
    derjaLatin: 'dhaw',
  },
  'ac-repair': {
    fr: 'climatisation',
    en: 'air conditioning',
    ar: 'إصلاح المكيفات',
    derjaAr: 'الكليماتيزور',
    derjaLatin: 'climatiseur',
  },
  carpentry: {
    fr: 'menuiserie',
    en: 'carpentry',
    ar: 'النجارة',
    derjaAr: 'النجارة',
    derjaLatin: 'najjar',
  },
  painting: {
    fr: 'peinture',
    en: 'painting',
    ar: 'الدهان',
    derjaAr: 'الصباغة',
    derjaLatin: 'dohn',
  },
  cleaning: {
    fr: 'nettoyage',
    en: 'cleaning',
    ar: 'التنظيف',
    derjaAr: 'التنظيف',
    derjaLatin: 'femme de menage',
  },
  locksmith: {
    fr: 'serrurerie',
    en: 'locksmith work',
    ar: 'الأقفال',
    derjaAr: 'السرّورات',
    derjaLatin: 'kouba',
  },
  appliances: {
    fr: 'électroménager',
    en: 'appliance repair',
    ar: 'الأجهزة المنزلية',
    derjaAr: 'الإلكترومينجي',
    derjaLatin: 'electromenager',
  },
};

// Who the client is shown, in derja in Latin letters: the French word of the trade, plural.
const PROVIDER_NAMES: Record<CategorySlug, string> = {
  plumbing: 'plombiers',
  electricity: 'electriciens',
  'ac-repair': 'techniciens clim',
  carpentry: 'menuisiers',
  painting: 'dahhena',
  cleaning: 'agents de nettoyage',
  locksmith: 'salle7in l kweb',
  appliances: 'techniciens electromenager',
};

const SUGGEST: Record<Script, (trade: string, providers: string) => string> = {
  fr: (trade) =>
    `Compris, c’est pour la ${trade}. Je vous montre les professionnels proches de chez vous : choisissez-en un et confirmez votre demande.`,
  en: (trade) =>
    `Got it, this is about ${trade}. I will show you the providers near you: choose one and confirm your request.`,
  ar: (trade) =>
    `فهمت، الأمر يتعلق ب${trade}. سأعرض لك المختصين القريبين منك، اختر واحدا وأكد طلبك.`,
  derjaAr: (trade) =>
    `فهمتك، عندك مشكل في ${trade}. هاو الصنايعية القراب ليك، اختار واحد واعمل الحجز.`,
  derjaLatin: (trade, providers) =>
    `Fhemtek, 3andek mochkla fl ${trade}. Hethom ${providers} 9rab lik, ekhtar wa7ed w a3mel l 7ajz.`,
};

const ASK_MORE: Record<Script, string> = {
  fr: 'Pouvez-vous me dire quel est le problème exactement ? Par exemple : une fuite d’eau, une panne d’électricité, un climatiseur, une serrure...',
  en: 'Can you tell me exactly what the problem is? For example: a water leak, a power cut, an air conditioner, a lock...',
  ar: 'ما هي المشكلة بالضبط؟ مثلا: تسرب ماء، انقطاع الكهرباء، مكيف، قفل...',
  derjaAr: 'شنوّة المشكل بالضبط؟ مثلاً: فويت ماء، ضو مقصوص، كليماتيزور، سرّورة…',
  derjaLatin: 'Chnowa l mochkla bedhabt? Mathalan: fuite mta3 mee, dhaw ma9sous, clim, kouba…',
};

// The quick replies of the question: the main trades, in the words of the client. Each one contains a keyword of
// the trade (tests/chatbot/fallback.test.ts checks it), so tapping it sends a message that finds the
// category. At most 30 characters each.
const QUICK_REPLIES: Record<Script, string[]> = {
  fr: ['Plomberie', 'Électricité', 'Climatisation', 'Serrurerie'],
  en: ['Plumbing', 'Electricity', 'Air conditioning', 'Locksmith'],
  ar: ['سباكة', 'كهرباء', 'تكييف', 'أقفال'],
  // Chosen by Malek: each one holds a keyword of its trade (البلومبي, اليكتريسيان, كليماتيزور, الكوب).
  derjaAr: ['نستحق البلومبي', 'اليكتريسيان', 'صلاح كليماتيزور', 'صلاح الكوب'],
  derjaLatin: [
    '3andi mochkla fl sabbela',
    '3andi mochkla fl dhaw',
    '3andi mochkla fl climatiseur',
    '3andi mochkla fl 9fal',
  ],
};

// ---------------------------------------------------------------------------------------------
// The answer
// ---------------------------------------------------------------------------------------------

function emergencyReply(danger: Danger, script: Script): string {
  if (danger.kind === 'hurt') return HURT_ONLY[script];
  if (
    danger.kind === 'electric' &&
    danger.hurt &&
    (script === 'derjaAr' || script === 'derjaLatin')
  ) {
    return SHOCK_DERJA[script];
  }
  return EMERGENCY[danger.kind][script] + (danger.hurt ? AMBULANCE[script] : '');
}

// The fallback reply to the (already masked) message of the client. It never fails and never calls
// anything: the same message always gets the same reply.
export function keywordFallback(message: string): ChatReply {
  const script = detectScript(message);
  const language = LANGUAGE_OF[script];

  const danger = detectDanger(message);
  if (danger) {
    const reply = emergencyReply(danger, script);
    return { reply, category: null, urgency: 'urgent', action: 'answer', language, safety: 'ok' };
  }

  const category = findCategory(message);
  if (category) {
    return {
      reply: SUGGEST[script](TRADE_NAMES[category][script], PROVIDER_NAMES[category]),
      category,
      urgency: 'normal',
      action: 'suggest_providers',
      language,
      safety: 'ok',
    };
  }

  return {
    reply: ASK_MORE[script],
    category: null,
    urgency: 'normal',
    action: 'ask_more',
    language,
    safety: 'ok',
    quickReplies: QUICK_REPLIES[script],
    summary: null,
  };
}
