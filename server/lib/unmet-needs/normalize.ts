import { normalizeText } from '@/lib/chatbot/categories';

// The key that groups the same need written in different ways ("Jardinier", "jardinier ", "JARDINIER"):
// no case, no accents, no Arabic diacritics, one space between words (normalizeText of the chatbot). A text
// with no letter at all gives an empty key: the route refuses it.
export function normalizeNeed(text: string): string {
  return normalizeText(text);
}
