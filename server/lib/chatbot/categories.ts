import { CATEGORY_SLUGS, type CategorySlug } from './types';

// Keywords of each category, used by the fallback when Gemini can not answer (docs/chatbot.md,
// "Fallback"). Plain data, grouped by language:
//   fr, en        French and English
//   ar            standard Arabic
//   derjaAr       Tunisian derja in Arabic script
//   derjaLatin    Tunisian derja in Latin script ("arabizi": 3 = ع, 7 = ح, 9 = ق...)
// Write them as people write them; matching ignores case, accents and Arabic diacritics (see
// normalizeText). The derja spellings are not standard: they come from how people write, so add the
// ones you see in real messages.
// Do not add a word that belongs to two trades or to a common phrase (for example "porte" or
// "مفتاح الضو"): it would send the client to the wrong trade.
export type KeywordGroup = 'fr' | 'en' | 'ar' | 'derjaAr' | 'derjaLatin';

export const CATEGORY_KEYWORDS: Record<CategorySlug, Record<KeywordGroup, string[]>> = {
  plumbing: {
    fr: [
      'plomberie',
      'plombier',
      'robinet',
      'fuite',
      'canalisation',
      'evier',
      'lavabo',
      'chasse d eau',
      'toilettes',
      'siphon',
      'tuyau',
      'chauffe eau',
      'debouchage',
      'baignoire',
    ],
    en: [
      'plumber',
      'plumbing',
      'faucet',
      'tap',
      'leak',
      'leaking',
      'pipe',
      'drain',
      'sink',
      'toilet',
      'water heater',
      'clogged',
    ],
    ar: [
      'سباكة',
      'سباك',
      'حنفية',
      'تسرب',
      'تسريب',
      'ماسورة',
      'مواسير',
      'مجاري',
      'حوض',
      'مغسلة',
      'ماء',
    ],
    derjaAr: [
      'روبيني',
      'روبينيه',
      'حنفية',
      'يقطر',
      'سباك',
      'بلومبري',
      'بلومبي',
      'البلومبي',
      'سبالة',
      'يشرشر',
      'مسدود',
      'تسرب',
      // Derja chosen by Malek: water (ماء, ماي), it overflows (فايض), a blocked drain (مبلوكية, ما حبش يهبط).
      'ماء',
      'ماي',
      'فايض',
      'مبلوكية',
      'ما حبش يهبط',
    ],
    derjaLatin: [
      'robini',
      'robinet',
      'sabbak',
      'sabbela',
      // Old words for a leak: not written any more by the bot, but a client may still write them.
      'ycharcher',
      'yetna9a9',
      // Derja chosen by Malek: water, it overflows, it drips, a blocked drain.
      'mee',
      'fayedh',
      'y9atter',
      'mtblokia',
      'ma7abch yahbt',
      'sbak',
      'sebbak',
      'sabak',
      'plombi',
      'plomberi',
      'yet9ter',
      'tsarrab',
      'msaded',
    ],
  },
  electricity: {
    fr: [
      'electricite',
      'electricien',
      'courant',
      'prise',
      'interrupteur',
      'disjoncteur',
      'fusible',
      'court circuit',
      'ampoule',
      'tableau electrique',
      'lustre',
    ],
    en: [
      'electrician',
      'electricity',
      'electrical',
      'socket',
      'outlet',
      'switch',
      'breaker',
      'wiring',
      'wire',
      'power outage',
      'light bulb',
      'lights',
      'lighting',
      'short circuit',
    ],
    ar: ['كهرباء', 'كهربائي', 'كهربجي', 'تيار', 'سلك', 'اسلاك', 'قاطع', 'مأخذ'],
    derjaAr: ['كهربا', 'كهرابا', 'ضو', 'ضوء', 'فيشة', 'كوران', 'سلك', 'اليكتريسيان', 'يكتريسيان'],
    derjaLatin: [
      'kahraba',
      'kahrba',
      'kahrbaji',
      'kahrabji',
      'trisian',
      'trissian',
      'tricien',
      'dhaw',
      'dhou',
      'kouran',
      'courant',
    ],
  },
  'ac-repair': {
    fr: ['climatiseur', 'climatisation', 'clim', 'split', 'climatiseurs'],
    en: ['air conditioner', 'air conditioning', 'aircon', 'hvac', 'ac'],
    ar: ['مكيف', 'مكيفات', 'تكييف', 'مكيف هواء'],
    derjaAr: ['كليم', 'كليماتيزور', 'كليمه', 'مكيف'],
    derjaLatin: [
      'clim',
      'klim',
      'klima',
      'climatiseur',
      'klimatizour',
      'klimatizor',
      'climatizour',
      'mkayef',
      'mkayf',
    ],
  },
  carpentry: {
    fr: ['menuiserie', 'menuisier', 'placard', 'parquet', 'etagere', 'meuble', 'charpente'],
    en: [
      'carpenter',
      'carpentry',
      'woodwork',
      'wooden',
      'wood',
      'wardrobe',
      'cupboard',
      'shelf',
      'furniture',
    ],
    ar: ['نجارة', 'نجار', 'خشب', 'خزانة', 'أثاث', 'باركي'],
    derjaAr: ['نجار', 'خشب', 'دولاب', 'بيبان'],
    derjaLatin: [
      'njar',
      'najjar',
      'nejjar',
      'nejar',
      'nejjara',
      'njara',
      // Objects of carpentry that the reply names: a window, a board.
      'chobbek',
      'chebbek',
      'lou7',
      'khchab',
      'khachab',
      'dolab',
      'armoire',
    ],
  },
  painting: {
    fr: ['peinture', 'peintre', 'peindre', 'repeindre', 'ravalement'],
    en: ['paint', 'painter', 'painting', 'repaint'],
    ar: ['دهان', 'دهن', 'طلاء', 'صباغة', 'صباغ'],
    derjaAr: ['صباغ', 'صباغة', 'دهن', 'تدهن', 'ندهن', 'نصبغو', 'نصبغ', 'تصبغ'],
    derjaLatin: [
      'sabagh',
      'sabbagh',
      'sebbagh',
      'sbagh',
      'sibagha',
      'sebagha',
      'sbigha',
      'sbagha',
      'dohn',
      'tedhen',
      'nedhen',
      'dahhen',
      'dahhena',
      'nsabbagh',
      'nsabagh',
      'nsebbagh',
    ],
  },
  cleaning: {
    fr: ['nettoyage', 'nettoyer', 'menage', 'femme de menage', 'vitres', 'desinfection'],
    en: ['cleaning', 'cleaner', 'clean', 'housekeeping', 'maid', 'disinfection'],
    ar: ['تنظيف', 'نظافة', 'منظف', 'تعقيم'],
    derjaAr: ['تنظيف', 'نضافة', 'ميناج', 'منيج', 'تنظف', 'تنظفلي', 'ننظف'],
    derjaLatin: [
      'tandhif',
      'tnadhif',
      'nadhafa',
      'nadhfa',
      'nedhafa',
      'tnadhef',
      'tnadhfli',
      'nnadhef',
      'menage',
    ],
  },
  locksmith: {
    fr: ['serrurerie', 'serrurier', 'serrure', 'cle', 'cles', 'cadenas', 'verrou'],
    en: ['locksmith', 'lock', 'locked', 'key', 'keys', 'padlock', 'deadbolt'],
    ar: ['قفل', 'اقفال', 'مفتاح', 'مفاتيح', 'الباب مسكر', 'مفتاح ضاع'],
    derjaAr: ['قفل', 'مفتاح', 'مفاتيح', 'سرورة', 'سرورات', 'الكوب', 'كوبة', 'ساروت', 'سيرور'],
    derjaLatin: [
      'serrure',
      'serrourou',
      'serourou',
      'serrouri',
      '9fal',
      'kouba',
      'kweb',
      '9fel',
      'mfatih',
      'meftah',
      'cle',
    ],
  },
  appliances: {
    fr: [
      'electromenager',
      'machine a laver',
      'lave linge',
      'lave vaisselle',
      'refrigerateur',
      'frigo',
      'congelateur',
      'four',
      'cuisiniere',
      'micro ondes',
      'seche linge',
    ],
    en: [
      'appliance',
      'appliances',
      'washing machine',
      'washer',
      'dryer',
      'dishwasher',
      'fridge',
      'refrigerator',
      'freezer',
      'oven',
      'microwave',
      'stove',
      'cooker',
    ],
    ar: ['غسالة', 'ثلاجة', 'فرن', 'ميكروويف', 'مجمد', 'اجهزة منزلية'],
    derjaAr: ['غسالة', 'ثلاجة', 'براد', 'فريجو', 'فريجيدار', 'فرن', 'إلكترومينجي'],
    derjaLatin: [
      'ghassala',
      'ghassela',
      'ghassla',
      'ghasala',
      'frigo',
      'frigidaire',
      'frigidar',
      'thallaja',
      'tallaja',
      'tellaja',
    ],
  },
  // The trades added with the trade requests (R21, M25). Only words that are certain: French and English
  // words, standard Arabic, and the French words that derja uses as they are. The derja words
  // (derjaAr, derjaLatin) of these 8 trades are exactly the ones validated by Malek (docs/chatbot.md).
  gardening: {
    fr: ['jardinage', 'jardinier', 'jardin', 'pelouse', 'taille haie', 'arrosage', 'tonte'],
    en: ['gardening', 'gardener', 'garden', 'lawn', 'hedge', 'mowing'],
    ar: ['بستنة', 'بستاني', 'حديقة', 'عشب', 'سياج'],
    derjaAr: ['جنينة'],
    derjaLatin: ['jnina', 'jardin', 'gazon'],
  },
  masonry: {
    fr: ['maconnerie', 'macon', 'briques', 'ciment', 'beton', 'parpaing'],
    en: ['masonry', 'mason', 'bricklayer', 'bricks', 'cement', 'concrete'],
    ar: ['بناء', 'بنّاء', 'اسمنت', 'خرسانة', 'طوب'],
    derjaAr: ['بنّاي', 'ماصون'],
    derjaLatin: ['banney', 'bennay', 'bannay', 'maçon'],
  },
  tiling: {
    fr: [
      'carrelage',
      'carreleur',
      'carreaux',
      'faience',
      'joints de carrelage',
      'pose de carrelage',
    ],
    en: ['tiling', 'tiler', 'tiles', 'tile'],
    ar: ['تبليط', 'بلاط', 'مبلط', 'سيراميك'],
    derjaAr: ['كارو', 'بلاط'],
    derjaLatin: ['carro', 'carrelage', 'blat'],
  },
  heating: {
    fr: ['chauffage', 'chauffagiste', 'radiateur', 'chaudiere', 'thermostat', 'chauffage central'],
    en: ['heating', 'radiator', 'boiler', 'central heating'],
    ar: ['تدفئة', 'مدفئة', 'مشعاع', 'سخان', 'سخان الماء'],
    derjaAr: ['شوفاج', 'سخان'],
    derjaLatin: ['chauffage', 'sakhan'],
  },
  ironwork: {
    fr: [
      'ferronnerie',
      'ferronnier',
      'soudure',
      'soudeur',
      'portail',
      'garde corps',
      'grille de fenetre',
      'rampe en fer',
    ],
    en: ['ironwork', 'welding', 'welder', 'gate', 'railing', 'wrought iron'],
    ar: ['حدادة', 'اشغال الحديد', 'لحام', 'لحّام', 'بوابة', 'درابزين', 'باب حديد', 'شباك حديد'],
    derjaAr: ['حدّاد'],
    derjaLatin: ['7added'],
  },
  'aluminium-joinery': {
    fr: [
      'aluminium',
      'menuisier aluminium',
      'menuiserie aluminium',
      'fenetre aluminium',
      'baie vitree',
      'double vitrage',
      'vitrerie',
      'vitrier',
    ],
    en: ['aluminium', 'aluminum', 'aluminium windows', 'double glazing', 'glazier'],
    ar: ['المنيوم', 'نجارة الالمنيوم', 'زجاج', 'نوافذ المنيوم'],
    derjaAr: ['ألومينيوم'],
    derjaLatin: ['aluminium', 'fenetre aluminium', 'menuisier aluminium'],
  },
  moving: {
    fr: [
      'demenagement',
      'demenageur',
      'demenager',
      'camion de demenagement',
      'transport de meubles',
      'transporter mes meubles',
      'transporter les meubles',
      'nouvel appartement',
    ],
    en: [
      'moving',
      'movers',
      'removals',
      'moving house',
      'moving truck',
      'moving company',
      'move house',
      'move to a new',
      'carry my furniture',
      'move my furniture',
    ],
    ar: ['نقل اثاث', 'نقل الاثاث', 'ترحيل', 'ترحيل اثاث', 'شاحنة نقل', 'شركة نقل'],
    derjaAr: ['تنقيل', 'تنقيل الاثاث', 'تنقلي الدار', 'تنقل الدار'],
    derjaLatin: ['demenagement', 'tan9il', 'tanqil', 'yen9lou el dar', 'yen9el el dar'],
  },
  'satellite-tv': {
    fr: ['parabole', 'antenne', 'antenne tv', 'satellite', 'decodeur', 'installation tv'],
    en: ['satellite', 'satellite dish', 'dish', 'antenna', 'set top box'],
    ar: ['صحن لاقط', 'صحون لاقطة', 'دش', 'ريسيفر', 'هوائي', 'ستالايت', 'ستلايت'],
    derjaAr: ['بارابول', 'ريسيفور'],
    derjaLatin: ['parabole', 'antenne', 'recepteur'],
  },
};

const ARABIC_LETTER = /[؀-ۿ]/;

// Puts a text in a form where two spellings of the same word are equal: lower case, no accents
// (é → e), no Arabic diacritics or tatweel, one form of alef (أ إ آ → ا), ى → ي, ة → ه, and every
// character that is not a letter or a digit (punctuation, apostrophes) becomes a space. Digits stay:
// in derja they are letters ("3andi", "9fal").
export function normalizeText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ًͯ-ٰٟـ]/g, '')
    .toLowerCase()
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

// Common one-letter or short prefixes and endings of an Arabic word: "المكيف" (the AC), "وحنفية"
// (and a tap), "حنفيتي" (my tap). Without them, a keyword would only match the bare word.
const ARABIC_PREFIXES = new Set([
  '',
  'ال',
  'وال',
  'بال',
  'فال',
  'كال',
  'لل',
  'و',
  'ب',
  'ل',
  'ف',
  'ك',
]);
const ARABIC_SUFFIXES = new Set([
  '',
  'ي',
  'ك',
  'ه',
  'ها',
  'نا',
  'كم',
  'هم',
  'ات',
  'ين',
  'ون',
  'ان',
]);

function matchesWithAffixes(word: string, stem: string, suffixes: (rest: string) => boolean) {
  for (let at = word.indexOf(stem); at !== -1; at = word.indexOf(stem, at + 1)) {
    if (ARABIC_PREFIXES.has(word.slice(0, at)) && suffixes(word.slice(at + stem.length))) {
      return true;
    }
  }
  return false;
}

function arabicWordMatches(word: string, keyword: string): boolean {
  if (matchesWithAffixes(word, keyword, (rest) => ARABIC_SUFFIXES.has(rest))) {
    return true;
  }
  // A final ة (written ه once normalised) becomes ت before a pronoun: حنفية → حنفيتي (my tap).
  if (keyword.length > 2 && keyword.endsWith('ه')) {
    const stem = keyword.slice(0, -1);
    return matchesWithAffixes(
      word,
      stem,
      (rest) => rest.startsWith('ت') && ARABIC_SUFFIXES.has(rest.slice(1)),
    );
  }
  return false;
}

// A Latin keyword matches a whole word, with an optional plural: "prise" matches "prises" but not
// "surprise".
function latinWordMatches(word: string, keyword: string): boolean {
  if (word === keyword || word === `${keyword}s` || word === `${keyword}x`) {
    return true;
  }
  // One typo in a long word ("plombié", "peintrure"). Short words must be exact: "tap" and "tab" are
  // two words.
  return keyword.length >= 7 && word.length >= 6 && oneEditApart(word, keyword);
}

// True when the two words differ by one inserted, removed, replaced letter or two swapped letters.
function oneEditApart(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) {
    return false;
  }
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) {
    i += 1;
  }
  if (i === a.length || i === b.length) {
    return true;
  }
  if (a.length === b.length) {
    const restEqual = a.slice(i + 1) === b.slice(i + 1);
    const swapped = a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2);
    return restEqual || swapped;
  }
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
}

type PreparedKeyword = { slug: CategorySlug; keyword: string; arabic: boolean; phrase: boolean };

// Normalised once, when the module loads. Duplicates inside a category (the same word in two
// groups) are counted once.
const PREPARED_KEYWORDS: PreparedKeyword[] = CATEGORY_SLUGS.flatMap((slug) => {
  const words = new Set(Object.values(CATEGORY_KEYWORDS[slug]).flat().map(normalizeText));
  return [...words].map((keyword) => ({
    slug,
    keyword,
    arabic: ARABIC_LETTER.test(keyword),
    phrase: keyword.includes(' '),
  }));
});

export type CategoryMatch = { slug: CategorySlug; score: number };

type RankedMatch = CategoryMatch & { longest: number; exact: number };

// The categories whose keywords appear in a message. `score` is the number of different keywords found,
// `longest` the number of words of the longest keyword found ("نقل اثاث" is 2 words, "اثاث" is 1).
function rankCategories(text: string): RankedMatch[] {
  const normalized = normalizeText(text);
  if (normalized === '') {
    return [];
  }
  const words = normalized.split(' ');
  const padded = ` ${normalized} `;
  const scores = new Map<CategorySlug, number>();
  const longest = new Map<CategorySlug, number>();
  const exact = new Map<CategorySlug, number>();

  for (const { slug, keyword, arabic, phrase } of PREPARED_KEYWORDS) {
    const found = phrase
      ? padded.includes(` ${keyword} `)
      : words.some((word) =>
          arabic ? arabicWordMatches(word, keyword) : latinWordMatches(word, keyword),
        );
    if (found) {
      scores.set(slug, (scores.get(slug) ?? 0) + 1);
      longest.set(slug, Math.max(longest.get(slug) ?? 0, keyword.split(' ').length));
      // A keyword found with one typo counts less than one found as written.
      const written =
        phrase ||
        arabic ||
        words.some((word) => word === keyword || word === `${keyword}s` || word === `${keyword}x`);
      if (written) exact.set(slug, (exact.get(slug) ?? 0) + 1);
    }
  }

  return CATEGORY_SLUGS.flatMap((slug) => {
    const score = scores.get(slug);
    return score === undefined
      ? []
      : [{ slug, score, longest: longest.get(slug) ?? 1, exact: exact.get(slug) ?? 0 }];
  }).sort((a, b) => b.score - a.score || b.longest - a.longest || b.exact - a.exact);
}

// The categories whose keywords appear in a message, best first. The score is the number of
// different keywords found; when two categories have the same score, the one with the longer keyword
// comes first ("نقل اثاث" is moving, "اثاث" alone is carpentry). A message with no keyword gives an empty
// list. Then the one with more keywords written as they are (not with a typo). Other equal results keep the order of CATEGORY_SLUGS, so the result is always the same.
export function matchCategories(text: string): CategoryMatch[] {
  return rankCategories(text).map(({ slug, score }) => ({ slug, score }));
}

// The category of a message, or null when there is none or when two categories are equally likely
// (the fallback then asks the client for more details instead of guessing).
export function findCategory(text: string): CategorySlug | null {
  const [best, second] = rankCategories(text);
  if (
    !best ||
    (second &&
      second.score === best.score &&
      second.longest === best.longest &&
      second.exact === best.exact)
  ) {
    return null;
  }
  return best.slug;
}
