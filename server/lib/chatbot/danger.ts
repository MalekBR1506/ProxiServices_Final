import { normalizeText } from './categories';

// Danger words of the keyword fallback (docs/chatbot.md, "Fallback"). When no model can answer, a
// message that talks about gas, fire, sparks, an electric shock or somebody who is hurt gets a fixed
// emergency reply BEFORE anything else is looked at: a client in danger must not be sent to a trade.
//
// Plain data, grouped by what the word means. Every list holds the words in French, English, Arabic,
// derja in Arabic script and derja in Latin script ("arabizi": 3 = ع, 7 = ح, 9 = ق). Write them as
// people write them: matching ignores case, accents and Arabic diacritics (normalizeText).
//
// Several words are kept together as one phrase ("odeur de gaz"): "gaz" alone is not a danger ("ma
// cuisinière à gaz ne s'allume pas"), the smell or the leak is. Prefer a phrase over a single word when
// the single word would also be a normal request.

export type DangerKind = 'gas' | 'fire' | 'electric' | 'hurt';

const GAS = [
  // fr
  'odeur de gaz',
  'odeur du gaz',
  'sent le gaz',
  'sens le gaz',
  'fuite de gaz',
  'fuite du gaz',
  'fuite gaz',
  // en
  'gas smell',
  'smell of gas',
  'smells like gas',
  'smell gas',
  'smells gas',
  'gas leak',
  'leaking gas',
  // ar
  'رائحة غاز',
  'رائحة الغاز',
  'تسرب غاز',
  'تسرب الغاز',
  'تسريب غاز',
  'تسريب الغاز',
  // derja, Arabic script
  'ريحة غاز',
  'ريحة الغاز',
  'ريحة قاز',
  'ريحة القاز',
  // derja, Latin script
  'ri7et gaz',
  'ri7et el gaz',
  'ri7et lgaz',
  'ri7et gas',
  'ri7et el gas',
  'ri7et ghaz',
  'ri7a gaz',
  'ri7a el gaz',
  'ri7 gaz',
  'rihet gaz',
  'rihet el gaz',
  'rihet ghaz',
];

const FIRE = [
  // fr
  'incendie',
  'feu',
  'au feu',
  'prend feu',
  'prends feu',
  'pris feu',
  'flamme',
  'flammes',
  'fumee',
  'ca brule',
  'odeur de brule',
  'odeur de brulure',
  'sent le brule',
  // en
  'fire',
  'smoke',
  'flames',
  'burning smell',
  'smell of burning',
  'smells like burning',
  'smell burning',
  'something burning',
  'something is burning',
  // ar
  'حريق',
  'حريقة',
  'نار',
  'دخان',
  'لهب',
  'رائحة حرق',
  // derja, Arabic script
  'ريحة حرق',
  'ريحة محروق',
  'شعلت',
  'تشعل',
  'شعلة',
  // derja, Latin script
  'nar',
  '7ari9a',
  '7ri9a',
  'harika',
  'dokhan',
  'd5an',
  'doukhan',
  'dokhkhan',
  'chaalet',
  'cha3let',
  'tcha3let',
  'tchaalet',
  'cha3la',
];

const SPARKS = [
  // fr
  'etincelle',
  'etincelles',
  // en
  'spark',
  'sparks',
  'sparking',
  'sparked',
  // ar and derja, Arabic script
  'شرارة',
  'شرارات',
  'شرر',
  'تشرر',
  'يشرر',
  // derja, Latin script
  'chrara',
  'chrar',
  'tchrar',
  'ychrar',
  'charara',
  'sharara',
];

// An electric shock: the client, or somebody else, has been hurt by the current.
const SHOCK = [
  // fr
  'electrocute',
  'electrocutee',
  'electrocution',
  'decharge electrique',
  'choc electrique',
  'pris le courant',
  'pris une decharge',
  'recu une decharge',
  // en
  'electric shock',
  'electrocuted',
  'got shocked',
  'got a shock',
  'shocked me',
  // ar
  'صعقة',
  'صعق',
  'صعقني',
  'صعقتني',
  // derja, Arabic script
  'تكهربت',
  'تكهرب',
  'كهربني',
  'كهربتني',
  // derja, Latin script
  'tkahrabt',
  'tkahrab',
  'tkahrbet',
  'tkahrabet',
  'kahrabni',
  'kahrbetni',
];

// Somebody is hurt or unwell: the SAMU (190) is called, whatever the cause.
const HURT = [
  // fr
  'blesse',
  'blessee',
  'blesses',
  'blessure',
  'inconscient',
  'inconsciente',
  'evanoui',
  'evanouie',
  'intoxique',
  'intoxication',
  // en
  'hurt',
  'injured',
  'unconscious',
  'fainted',
  'passed out',
  'poisoned',
  // ar
  'مصاب',
  'جريح',
  'اغماء',
  'اغمي',
  'مغمي',
  'مختنق',
  'اختناق',
  'تسمم',
  // derja, Arabic script
  'جرحني',
  'تجرح',
  'غمي',
  // derja, Latin script
  'tjar7',
  'mjar7',
  'mghmi',
  'ghma',
  'ghmi',
  'tsamem',
];

const ARABIC_LETTER = /[؀-ۿ]/;
// "الدخان" (the smoke), "ونار" (and fire): the word of the list with a prefix.
const ARABIC_PREFIX = /^(?:وال|بال|فال|كال|لل|ال|و|ب|ل|ف|ك)/;

type PreparedWord = { keyword: string; arabic: boolean; phrase: boolean };

function prepare(words: readonly string[]): PreparedWord[] {
  return words.map((word) => {
    const keyword = normalizeText(word);
    return { keyword, arabic: ARABIC_LETTER.test(keyword), phrase: keyword.includes(' ') };
  });
}

// Does the (normalised) text hold one of these words? A phrase is looked for as a whole, a Latin word as
// a whole word ("feu" is not in "feutre", "nar" is not in "narrow"), an Arabic word with or without
// one of the usual prefixes.
function holdsOneOf(normalized: string, tokens: readonly string[], words: PreparedWord[]): boolean {
  const padded = ` ${normalized} `;
  return words.some(({ keyword, arabic, phrase }) => {
    if (phrase) return padded.includes(` ${keyword} `);
    if (arabic) {
      return tokens.some(
        (token) => token === keyword || token.replace(ARABIC_PREFIX, '') === keyword,
      );
    }
    return tokens.includes(keyword);
  });
}

const PREPARED = {
  gas: prepare(GAS),
  fire: prepare(FIRE),
  sparks: prepare(SPARKS),
  shock: prepare(SHOCK),
  hurt: prepare(HURT),
};

export type Danger = {
  kind: DangerKind;
  // Somebody is hurt: the reply also gives the SAMU (190).
  hurt: boolean;
};

// The danger a message talks about, or null. Gas comes first, then fire, then sparks or a shock; a
// message about somebody who is hurt and nothing else is its own kind. `hurt` is true when a shock or a
// hurt person is mentioned, whatever the kind.
export function detectDanger(text: string): Danger | null {
  const normalized = normalizeText(text);
  if (normalized === '') return null;
  const tokens = normalized.split(' ');
  const has = (words: PreparedWord[]) => holdsOneOf(normalized, tokens, words);

  const shock = has(PREPARED.shock);
  const hurt = shock || has(PREPARED.hurt);

  if (has(PREPARED.gas)) return { kind: 'gas', hurt };
  if (has(PREPARED.fire)) return { kind: 'fire', hurt };
  if (shock || has(PREPARED.sparks)) return { kind: 'electric', hurt };
  if (hurt) return { kind: 'hurt', hurt: true };
  return null;
}

// The lists, for tests/chatbot/danger.test.ts: it checks that every word of every list is detected.
export const DANGER_WORDS = {
  gas: GAS,
  fire: FIRE,
  sparks: SPARKS,
  shock: SHOCK,
  hurt: HURT,
} as const;
