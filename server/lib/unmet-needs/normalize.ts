import { normalizeText } from '@/lib/chatbot/categories';

// The key that groups the same need written in different ways ("Jardinier", "jardinier ", "JARDINIER"):
// no case, no accents, no Arabic diacritics, one space between words (normalizeText of the chatbot). A text
// with no letter at all gives an empty key: the route refuses it.
export function normalizeNeed(text: string): string {
  return normalizeText(text);
}

export const KEYWORD_MAX_LENGTH = 100;

// Words that say "I want" or "I look for" and not what is wanted, in French, derja (Latin letters and
// Arabic) and English. Written as normalizeText gives them: an apostrophe is a space, so "d'une" is
// "d" and "une". The client's own spelling of the other words is never changed ("7added" stays).
const STOP_WORDS = new Set(
  [
    // French
    'je',
    'j',
    'tu',
    'il',
    'on',
    'nous',
    'me',
    'm',
    'moi',
    'un',
    'une',
    'des',
    'du',
    'de',
    'd',
    'le',
    'la',
    'les',
    'l',
    'au',
    'aux',
    'en',
    'et',
    'ou',
    'a',
    'ai',
    'suis',
    'est',
    'cherche',
    'chercher',
    'cherches',
    'recherche',
    'besoin',
    'faut',
    'veux',
    'voudrais',
    'souhaite',
    'avoir',
    'trouver',
    'quelqu',
    'qui',
    'que',
    'pour',
    'mon',
    'mes',
    'svp',
    's',
    'plait',
    'bonjour',
    'salut',
    'bonsoir',
    'stp',
    'cest',
    'c',
    // derja, Latin letters
    'n7eb',
    'nheb',
    'nhib',
    'n7ib',
    'nhabb',
    'n7abb',
    'nlawej',
    'nlawwej',
    'nlawaj',
    '3andi',
    '3andek',
    'lazem',
    'lazemni',
    'bech',
    'chkoun',
    'famma',
    'fama',
    'fama',
    'chnowa',
    'men',
    'fadhlek',
    'barcha',
    'el',
    'lel',
    'li',
    'wa7ed',
    'ya3tik',
    'ya3tikom',
    'aslema',
    'sa7a',
    // derja and Arabic letters
    'نحب',
    'نحبّ',
    'نحب',
    'نلوج',
    'نحتاج',
    'محتاج',
    'نريد',
    'اريد',
    'ابحث',
    'عن',
    'عندي',
    'واحد',
    'في',
    'من',
    'الي',
    'باش',
    'شكون',
    'فما',
    'فمة',
    'ال',
    'ل',
    'و',
    'برشا',
    'عسلامة',
    'مرحبا',
    // English
    'i',
    'im',
    'am',
    'want',
    'wanna',
    'need',
    'looking',
    'look',
    'for',
    'to',
    'the',
    'an',
    'my',
    'some',
    'someone',
    'somebody',
    'please',
    'pls',
    'who',
    'can',
    'find',
    'with',
    'of',
    'hi',
    'hello',
    'would',
    'like',
    'get',
    'me',
  ].map(normalizeText),
);

// What the need is about: the keyword of the chatbot when it gave one, otherwise the normalized text
// without the stop words. If nothing is left (the client only wrote "je cherche"), the whole normalized
// text is the keyword, so the need is never lost.
export function needKeyword(text: string, chatbotKeyword?: string | null): string {
  const given = chatbotKeyword ? normalizeNeed(chatbotKeyword) : '';
  if (given !== '') return given.slice(0, KEYWORD_MAX_LENGTH).trim();

  const normalized = normalizeNeed(text);
  const kept = normalized.split(' ').filter((word) => word !== '' && !STOP_WORDS.has(word));
  const keyword = kept.length > 0 ? kept.join(' ') : normalized;
  return keyword.slice(0, KEYWORD_MAX_LENGTH).trim();
}
