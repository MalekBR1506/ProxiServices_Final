import { findCategory, matchCategories, normalizeText } from './categories';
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
    // Words of the derja vocabulary chosen by Malek (leak, tap, kitchen, blocked drain) and of the quick
    // replies. "يقطر" and "يهبط" are not here: standard Arabic says them too.
    'يشرشر',
    'فايض',
    'مبلوكية',
    'ماي',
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
    'هذوما',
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
  // The derja vocabulary chosen by Malek: it overflows, it drips, blocked drain, water, tap, kitchen, "in".
  'ycharcher',
  'yetna9a9',
  'fayedh',
  'mtblokia',
  'yahbt',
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
  // In derja the place of a plumbing problem is the water ("fl mee" / "فل ماء"), never the plombier: he is
  // the person, not the place. The tap, the sink and the drain have their own name (TAP_NAMES).
  plumbing: {
    fr: 'plomberie',
    en: 'plumbing',
    ar: 'السباكة',
    derjaAr: 'ماء',
    derjaLatin: 'mee',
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
    derjaLatin: 'nejjara',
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
    derjaLatin: 'nadhafa',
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
  // The eight trades of the trade requests. Their derja words are the ones validated by Malek for the
  // keywords (categories.ts); the names around them follow the pattern of the first eight trades.
  gardening: {
    fr: 'jardinage',
    en: 'gardening',
    ar: 'البستنة',
    derjaAr: 'الجنينة',
    derjaLatin: 'jnina',
  },
  masonry: {
    fr: 'maçonnerie',
    en: 'masonry',
    ar: 'البناء',
    derjaAr: 'البنّاي',
    derjaLatin: 'banney',
  },
  tiling: {
    fr: 'carrelage',
    en: 'tiling',
    ar: 'التبليط',
    derjaAr: 'الكارو',
    derjaLatin: 'carro',
  },
  heating: {
    fr: 'chauffage',
    en: 'heating',
    ar: 'التدفئة',
    derjaAr: 'الشوفاج',
    derjaLatin: 'chauffage',
  },
  ironwork: {
    fr: 'ferronnerie',
    en: 'ironwork',
    ar: 'أشغال الحديد',
    derjaAr: 'الحدّاد',
    derjaLatin: '7added',
  },
  'aluminium-joinery': {
    fr: 'menuiserie aluminium',
    en: 'aluminium joinery',
    ar: 'نجارة الألمنيوم',
    derjaAr: 'الألومينيوم',
    derjaLatin: 'aluminium',
  },
  moving: {
    fr: 'déménagement',
    en: 'moving',
    ar: 'الترحيل',
    derjaAr: 'نقل الأثاث',
    derjaLatin: 'na9l el atheth',
  },
  'satellite-tv': {
    fr: 'télévision par satellite',
    en: 'satellite TV',
    ar: 'التلفزيون الفضائي',
    derjaAr: 'الريسيفور',
    derjaLatin: 'parabole',
  },
};

// A problem with the tap, the sink or the drain is "fl sabbela" / "فل سبّالة" (never the default word of a
// plumbing problem: that one is "fl mee").
const TAP_NAMES: Record<'derjaAr' | 'derjaLatin', string> = {
  derjaAr: 'سبّالة',
  derjaLatin: 'sabbela',
};
const TAP_WORDS = new Set(
  [
    'sabbela',
    'robinet',
    'robini',
    'mtblokia',
    'سبالة',
    'روبيني',
    'روبينيه',
    'حنفية',
    'مبلوكية',
  ].map(normalizeText),
);

// true when the text speaks of the tap, the sink or the drain.
function mentionsTap(text: string): boolean {
  return normalizeText(text)
    .split(' ')
    .some((token) => TAP_WORDS.has(token) || TAP_WORDS.has(token.replace(ARABIC_PREFIX, '')));
}

// What the problem is "in", for the replies: the trade, or the tap for a plumbing problem with it. In derja
// in Arabic letters the preposition comes with it: "فل ماء" and "فل سبّالة" for plumbing, "في الضو" for the
// other trades.
function tradeName(category: CategorySlug, script: Script, subject: string): string {
  if (script === 'derjaAr') {
    if (category !== 'plumbing') return `في ${TRADE_NAMES[category].derjaAr}`;
    return `فل ${mentionsTap(subject) ? TAP_NAMES.derjaAr : TRADE_NAMES.plumbing.derjaAr}`;
  }
  if (script === 'derjaLatin' && category === 'plumbing' && mentionsTap(subject)) {
    return TAP_NAMES.derjaLatin;
  }
  return TRADE_NAMES[category][script];
}

// What the client named, found in their message: the object of the work (a room or a wall to paint, an
// appliance). `map` goes from the normalised word to the name shown in the reply.
function namedWord(map: Map<string, string>, text: string): string | null {
  for (const token of normalizeText(text).split(' ')) {
    const name = map.get(token) ?? map.get(token.replace(ARABIC_PREFIX, ''));
    if (name) return name;
  }
  return null;
}
const wordMap = (pairs: string[][]) =>
  new Map(pairs.map(([word, name]) => [normalizeText(word), name]));

// Painting: "t7eb tedhen l salon" / "تحب تدهن الصالون": the room or the wall the client named.
const PAINT_OBJECTS = {
  derjaLatin: wordMap([
    ['salon', 'l salon'],
    ['chambre', 'l chambre'],
    ['koujina', 'l koujina'],
    ['7it', 'l 7it'],
    ['facade', 'l facade'],
    ['dar', 'l dar'],
  ]),
  derjaAr: wordMap([
    ['صالون', 'الصالون'],
    ['سالون', 'الصالون'],
    ['شمبر', 'الشمبر'],
    ['كوجينة', 'الكوجينة'],
    ['حيط', 'الحيط'],
    ['دار', 'الدار'],
  ]),
};

// Appliances: the repairers are named after the appliance of the client ("salle7in l frigidaire").
const APPLIANCE_OBJECTS = {
  derjaLatin: wordMap([
    ['frigo', 'frigidaire'],
    ['frigidaire', 'frigidaire'],
    ['frigider', 'frigidaire'],
    ['machine', 'machine'],
    ['machina', 'machine'],
    ['ghassala', 'machine'],
    ['four', 'four'],
  ]),
  derjaAr: wordMap([
    ['فريجيدار', 'الفريجيدار'],
    ['فريجيدير', 'الفريجيدار'],
    ['فريجو', 'الفريجيدار'],
    ['ماشينة', 'الماشينة'],
    ['ماشينه', 'الماشينة'],
    ['فور', 'الفور'],
  ]),
};

// Who the client is shown, in derja in Latin letters: "Hethom" and this, then ", akhtar we7ed w reservi".
// Never "techniciens": the repairers are "salle7in l ...".
function providerNameLatin(category: CategorySlug, subject: string): string {
  switch (category) {
    case 'plumbing':
      return 'el plombiers elli 9rab lik';
    case 'electricity':
      return 'el electriciens elli 9rab lik';
    case 'ac-repair':
      return 'salle7in l climatiseur elli 9rab lik';
    case 'carpentry':
      return 'el najjara elli 9rab lik';
    case 'painting':
      return 'el dahhena elli 9rab lik';
    case 'cleaning':
      return 'elli ynadhfou 9rab lik';
    case 'locksmith':
      return 'salle7in l kweb elli 9rab lik';
    case 'appliances':
      return `salle7in l ${namedWord(APPLIANCE_OBJECTS.derjaLatin, subject) ?? 'electromenager'} elli 9rab lik`;
    case 'gardening':
      return 'el jardiniers elli 9rab lik';
    case 'masonry':
      return 'el banney elli 9rab lik';
    case 'tiling':
      return 'el carreleurs elli 9rab lik';
    case 'heating':
      return 'salle7in l chauffage elli 9rab lik';
    case 'ironwork':
      return 'el 7addadin elli 9rab lik';
    case 'aluminium-joinery':
      return 'el aluminium elli 9rab lik';
    case 'moving':
      return 'el demenageurs elli 9rab lik';
    case 'satellite-tv':
      return 'salle7in l parabole elli 9rab lik';
  }
}

// The same closing in derja in Arabic letters: "هذوما [the trade] القراب ليك".
function providerNameArabic(category: CategorySlug, subject: string): string {
  switch (category) {
    case 'plumbing':
      return 'هذوما البلومبية القراب ليك';
    case 'electricity':
      return 'هذوما الإلكتريسيانات القراب ليك';
    case 'ac-repair':
      return 'هذوما صلّاحين الكليماتيزور القراب ليك';
    case 'carpentry':
      return 'هذوما النجّارة القراب ليك';
    case 'painting':
      return 'هذوما الدهّانة القراب ليك';
    case 'cleaning':
      return 'هذوما اللي ينظّفو القراب ليك';
    case 'locksmith':
      return 'هذوما صلّاحين الكوب القراب ليك';
    case 'appliances':
      return `هذوما صلّاحين ${namedWord(APPLIANCE_OBJECTS.derjaAr, subject) ?? 'الإلكترومينجي'} القراب ليك`;
    case 'gardening':
      return 'هذوما البستانية القراب ليك';
    case 'masonry':
      return 'هذوما البنّايين القراب ليك';
    case 'tiling':
      return 'هذوما الكارلورات القراب ليك';
    case 'heating':
      return 'هذوما صلّاحين الشوفاج القراب ليك';
    case 'ironwork':
      return 'هذوما الحدّادين القراب ليك';
    case 'aluminium-joinery':
      return 'هذوما صلّاحين الألومينيوم القراب ليك';
    case 'moving':
      return 'هذوما شركات نقل الأثاث القراب ليك';
    case 'satellite-tv':
      return 'هذوما صلّاحين الريسيفور القراب ليك';
  }
}

// Carpentry in derja in Latin letters names the OBJECT the client spoke of ("fl beb", "fl chobbek", "fl
// lou7"), not the trade. Without one of these words it falls back to the name of the trade.
const CARPENTRY_OBJECTS = new Map(
  [
    ['beb', 'beb'],
    ['bab', 'beb'],
    ['chobbek', 'chobbek'],
    ['chebbek', 'chobbek'],
    ['lou7', 'lou7'],
    ['dolab', 'dolab'],
    ['armoire', 'armoire'],
    ['placard', 'placard'],
    ['meuble', 'meuble'],
    ['parquet', 'parquet'],
  ].map(([word, name]) => [normalizeText(word), name]),
);

function namedCarpentryObject(text: string): string | null {
  for (const token of normalizeText(text).split(' ')) {
    const object = CARPENTRY_OBJECTS.get(token);
    if (object) return object;
  }
  return null;
}

// The first part of the reply in derja in Latin letters: what the client mentioned, not the trade
// ("3andek mochkla fl mee", "3andek mochkla fl chobbek", "t7eb tnadhef l dar").
function paintObject(script: 'derjaLatin' | 'derjaAr', subject: string): string {
  const object = namedWord(PAINT_OBJECTS[script], subject);
  return object ? ` ${object}` : '';
}

function derjaLatinProblem(category: CategorySlug, subject: string): string {
  if (category === 'cleaning') return 't7eb tnadhef l dar';
  if (category === 'painting') {
    return `t7eb tedhen${paintObject('derjaLatin', subject)}`;
  }
  if (category === 'carpentry') {
    return `3andek mochkla fl ${namedCarpentryObject(subject) ?? TRADE_NAMES.carpentry.derjaLatin}`;
  }
  return `3andek mochkla fl ${tradeName(category, 'derjaLatin', subject)}`;
}

const SUGGEST: Record<Script, (what: string, who: string) => string> = {
  fr: (trade) =>
    `Compris, c’est pour la ${trade}. Je vous montre les professionnels proches de chez vous : choisissez-en un et confirmez votre demande.`,
  en: (trade) =>
    `Got it, this is about ${trade}. I will show you the providers near you: choose one and confirm your request.`,
  ar: (trade) =>
    `فهمت، الأمر يتعلق ب${trade}. سأعرض لك المختصين القريبين منك، اختر واحدا وأكد طلبك.`,
  // `what` is what the client mentioned and `who` the providers that are shown (see suggestParts).
  derjaAr: (what, who) => `فهمتك، ${what}. ${who}، اختار واحد و ريزرفي.`,
  derjaLatin: (what, who) => `Fhemtek, ${what}. Hethom ${who}, akhtar we7ed w reservi.`,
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
  // Chosen by Malek: each one holds a keyword of its trade (ماء, اليكتريسيان, كليماتيزور, الكوب). The client
  // speaks, so "عندي" / "3andi" (the replies of the bot say "عندك" / "3andek").
  derjaAr: ['عندي مشكل فل ماء', 'اليكتريسيان', 'صلاح كليماتيزور', 'صلاح الكوب'],
  derjaLatin: [
    '3andi mochkla fl mee',
    '3andi mochkla fl dhaw',
    '3andi mochkla fl climatiseur',
    '3andi mochkla fl 9fal',
  ],
};

// ---------------------------------------------------------------------------------------------
// The answer
// ---------------------------------------------------------------------------------------------

// The two parts of a suggestion: what the client mentioned, and who is shown. In French, English and
// Arabic the second part is not used. Cleaning has its own sentence in both derja scripts.
function suggestParts(category: CategorySlug, script: Script, subject: string): [string, string] {
  if (script === 'derjaLatin') {
    return [derjaLatinProblem(category, subject), providerNameLatin(category, subject)];
  }
  if (script === 'derjaAr') {
    const who = providerNameArabic(category, subject);
    if (category === 'cleaning') return ['تحب تنظّف الدار', who];
    if (category === 'painting') return [`تحب تدهن${paintObject('derjaAr', subject)}`, who];
    return [`عندك مشكل ${tradeName(category, script, subject)}`, who];
  }
  return [tradeName(category, script, subject), ''];
}

// Hello, thanks: no information about the problem, so the earlier trade is not brought back by it.
const GREETING_WORDS = new Set(
  [
    'bonjour',
    'bonsoir',
    'salut',
    'coucou',
    'hello',
    'hi',
    'hey',
    'merci',
    'thanks',
    'salam',
    'aaslema',
    'aslema',
    'ahla',
    'marhba',
    'chokran',
    'مرحبا',
    'اهلا',
    'سلام',
    'عسلامة',
    'شكرا',
  ].map(normalizeText),
);

function isGreeting(message: string): boolean {
  const tokens = normalizeText(message).split(' ').filter(Boolean);
  return tokens.length > 0 && tokens.every((token) => GREETING_WORDS.has(token));
}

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

// ---------- The word of the client ----------

// The keyword fallback can not reason about a word it does not know, so it asks for more details and
// repeats the word of the client between quotes, as the client wrote it (same spelling and script). A
// message with an insult is never quoted, and a message with no usable word gets the generic question.
const FILLER_WORDS = new Set(
  [
    // French
    'je',
    'j',
    'ai',
    'jai',
    'un',
    'une',
    'le',
    'la',
    'les',
    'de',
    'des',
    'du',
    'mon',
    'ma',
    'mes',
    'ya',
    'il',
    'est',
    'en',
    'et',
    'ou',
    'pas',
    'ne',
    'qui',
    'que',
    'sur',
    'dans',
    'avec',
    'sans',
    'pour',
    'probleme',
    'panne',
    'besoin',
    'veux',
    'voudrais',
    'cherche',
    'chez',
    'moi',
    'svp',
    'merci',
    // English
    'i',
    'have',
    'a',
    'an',
    'the',
    'my',
    'is',
    'are',
    'it',
    'of',
    'in',
    'on',
    'with',
    'problem',
    'need',
    'want',
    'please',
    'thanks',
    'there',
    // Arabic and derja
    'عندي',
    'عندك',
    'مشكل',
    'مشكلة',
    'في',
    'فل',
    'ال',
    'من',
    'على',
    'ما',
    'فما',
    'فماش',
    'نحب',
    'نحبش',
    'برشا',
    'شوية',
    'ياسر',
    '3andi',
    '3andek',
    '3andna',
    'mochkla',
    'mochkel',
    'famma',
    'fama',
    'ma',
    'fel',
    'fl',
    'fil',
    'fi',
    'mel',
    'ml',
    'w',
    'wala',
    'n7eb',
    'nheb',
    'barcha',
    'chwaya',
    'yesser',
    'chnowa',
    'chnia',
    'aman',
    'brabi',
  ].map(normalizeText),
);

// Words that are never repeated back, even between quotes (the bot does not repeat an insult).
const INSULT_WORDS = new Set(
  [
    '7mar',
    'hmar',
    'kelb',
    'kalb',
    'zebi',
    'zeby',
    'nik',
    'nikmok',
    'a7mak',
    'ahmak',
    'ghaby',
    'gaby',
    'khra',
    'ta7an',
    'mou9ef',
    'merde',
    'connard',
    'connasse',
    'con',
    'idiot',
    'imbecile',
    'debile',
    'salaud',
    'putain',
    'pute',
    'enculé',
    'stupid',
    'fuck',
    'shit',
    'bastard',
    'asshole',
    'dumb',
    'moron',
    'حمار',
    'كلب',
    'غبي',
    'احمق',
    'زبي',
    'نيك',
    'خرا',
    'منيوك',
    'قحبة',
    'ملعون',
  ].map(normalizeText),
);

const MAX_QUOTED_LENGTH = 24;

// The words before the thing the client talks about ("fl zorbouta", "avec mon Bidule", "with my gizmo"),
// and the small words that can come between them and the thing. The bot only repeats a word that comes
// right after such a marker: it never guesses which word of a sentence matters.
const MARKER_WORDS = new Set(
  [
    'fl',
    'fel',
    'fil',
    'fi',
    'mel',
    'ml',
    'bel',
    'b',
    '3la',
    '3al',
    'avec',
    'sur',
    'sous',
    'dans',
    'pour',
    'with',
    'on',
    'in',
    'for',
    'about',
    'with',
    'في',
    'فل',
    'مع',
    'على',
    'من',
  ].map(normalizeText),
);
const SMALL_WORDS = new Set(
  [
    'mon',
    'ma',
    'mes',
    'le',
    'la',
    'les',
    'l',
    'un',
    'une',
    'my',
    'the',
    'a',
    'an',
    'el',
    'al',
    'mta3',
    'mtaa',
    'متاع',
    'ال',
  ].map(normalizeText),
);
// Places and words that are too general to be the object ("fl dar" is the whole house, not a thing).
const GENERAL_WORDS = new Set(
  [
    'dar',
    'bit',
    'maison',
    'house',
    'home',
    'appartement',
    'flat',
    'الدار',
    'دار',
    'بيت',
    'البيت',
    'لافابو',
    'help',
    'aide',
    'مساعدة',
  ].map(normalizeText),
);

// Is there an insult or a vulgar word in this text? Such a word is never repeated or saved.
export function hasInsult(text: string): boolean {
  return text
    .split(/[\s,;:!?.()«»"“”'’]+/u)
    .some((token) => token !== '' && INSULT_WORDS.has(normalizeText(token)));
}

// The word to repeat, in the spelling of the client, or null. It is the word right after a marker word
// ("fl", "avec", "with"...), in a short message, and never when an insult is in the message.
export function clientWord(message: string): string | null {
  const raw = message.split(/[\s,;:!?.()«»"“”'’]+/u).filter(Boolean);
  if (raw.length === 0 || raw.length > 8) return null;
  if (raw.some((token) => INSULT_WORDS.has(normalizeText(token)))) return null;

  for (let index = 0; index < raw.length; index += 1) {
    if (!MARKER_WORDS.has(normalizeText(raw[index]))) continue;
    let next = index + 1;
    while (next < raw.length && SMALL_WORDS.has(normalizeText(raw[next]))) next += 1;
    const word = raw[next];
    if (word === undefined) continue;
    const normalized = normalizeText(word);
    if (
      normalized.length >= 3 &&
      !/^\d+$/.test(normalized) &&
      !FILLER_WORDS.has(normalized) &&
      !GENERAL_WORDS.has(normalized) &&
      !MARKER_WORDS.has(normalized) &&
      word.length <= MAX_QUOTED_LENGTH
    ) {
      return word;
    }
  }
  return null;
}

const ASK_WORD: Record<Script, (word: string) => string> = {
  fr: (word) => `Quand vous dites « ${word} », c’est plutôt côté eau ou côté électricité ?`,
  en: (word) => `When you say "${word}", is it more about water or about electricity?`,
  ar: (word) => `عندما تقول "${word}"، هل تقصد الماء أم الكهرباء؟`,
  derjaAr: (word) => `تقول "${word}"، يعني فل ماء ولا فل ضو ؟`,
  derjaLatin: (word) => `Tqoul "${word}", y3ni fel mee wala fel dhaw ?`,
};

// No trade fits and the client already tried twice: say so, with the word of the client, and offer to save
// the request ("Enregistrer ma demande" in the app, POST /api/needs). The derja sentences are to be
// checked by Malek.
const OFFER_NEED: Record<Script, (word: string) => string> = {
  fr: (word) =>
    `Je n’ai pas encore de professionnel pour « ${word} ». Voulez-vous enregistrer votre demande ? L’équipe la verra.`,
  en: (word) =>
    `I do not have a professional for "${word}" yet. Do you want to save your request? The team will see it.`,
  ar: (word) => `ليس لدي حاليا مختص في "${word}". هل تريد حفظ طلبك؟ سيراه الفريق.`,
  derjaAr: (word) => `فهمتك، توا ما عندناش حد يخدم "${word}". تحب نسجّلو طلبك؟ الفريق باش يشوفو.`,
  derjaLatin: (word) =>
    `Fhemtek, tawa ma 3andnech 7ad ye5dem "${word}". T7eb nsajlou talabek ? L'équipe bech tchoufou.`,
};

// The word to save, or null when the fallback should still ask: the previous message had a word of the
// client (so it was asked about it), and this message has another one or says it again.
function offeredWord(
  message: string,
  word: string | null,
  previousUserMessage: string | undefined,
): string | null {
  if (previousUserMessage === undefined || isGreeting(message) || isGreeting(previousUserMessage)) {
    return null;
  }
  if (findCategory(previousUserMessage) !== null) return null;
  const previousWord = clientWord(previousUserMessage);
  if (previousWord === null) return null;
  if (word !== null) return word;
  const words = normalizeText(message).split(' ');
  return !hasInsult(message) && words.includes(normalizeText(previousWord)) ? previousWord : null;
}

// The fallback reply to the (already masked) message of the client. It never fails and never calls
// anything: the same message always gets the same reply.
export function keywordFallback(message: string, previousUserMessage?: string): ChatReply {
  const script = detectScript(message);
  const language = LANGUAGE_OF[script];

  const danger = detectDanger(message);
  if (danger) {
    const reply = emergencyReply(danger, script);
    return { reply, category: null, urgency: 'urgent', action: 'answer', language, safety: 'ok' };
  }

  // The category of the message. When the message names no trade at all ("Fl koujina", "Ycharcher barcha"),
  // the one of the previous message of the client is kept, as a person would understand it. A message that
  // names a trade wins, and a greeting does not bring an old trade back.
  let category = findCategory(message);
  let subject = message;
  if (
    previousUserMessage !== undefined &&
    matchCategories(message).length === 0 &&
    !isGreeting(message)
  ) {
    category = findCategory(previousUserMessage);
    subject = previousUserMessage;
  }
  if (category) {
    return {
      reply: SUGGEST[script](...suggestParts(category, script, subject)),
      category,
      urgency: 'normal',
      action: 'suggest_providers',
      language,
      safety: 'ok',
    };
  }

  // No trade found: ask for more details, with the word of the client when there is a safe one.
  const word = isGreeting(message) ? null : clientWord(message);

  // The client was already asked about an unknown word and writes again with an unknown word (or says the
  // same word again): do not ask a third time, offer to save the request with the word of the client.
  // A place ("Fl koujina") after a vague message is not that case: it asks for details again.
  const offered = offeredWord(message, word, previousUserMessage);
  if (offered !== null) {
    return {
      reply: OFFER_NEED[script](offered),
      category: null,
      urgency: 'normal',
      action: 'offer_save_need',
      language,
      safety: 'ok',
      quickReplies: [],
      summary: null,
      need: offered,
    };
  }

  return {
    reply: word ? ASK_WORD[script](word) : ASK_MORE[script],
    category: null,
    urgency: 'normal',
    action: 'ask_more',
    language,
    safety: 'ok',
    quickReplies: QUICK_REPLIES[script],
    summary: null,
  };
}
