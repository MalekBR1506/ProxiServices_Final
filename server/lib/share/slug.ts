// The slug of the share link of a provider (R34): "sami-trabelsi-k3x9". Made from the name, in plain
// Latin letters and digits, with a short random end so two providers with the same name never share a
// link and a slug can not be guessed from the name alone. A name with no Latin letter (written in Arabic)
// gives "artisan-k3x9".

export const SLUG_MAX = 64;
const BASE_MAX = 40;
const SUFFIX_LENGTH = 4;
const SUFFIX_CHARS = 'abcdefghijkmnpqrstuvwxyz23456789';

export const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

// "Sami Trabelsi" -> "sami-trabelsi", "Hédi Ben Salah" -> "hedi-ben-salah", "سامي" -> "artisan".
export function slugBase(name: string): string {
  const base = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, BASE_MAX)
    .replace(/-+$/g, '');
  return base === '' ? 'artisan' : base;
}

// `random` returns a number in [0, 1): Math.random in the app, a fixed sequence in the tests.
export function randomSuffix(random: () => number = Math.random): string {
  let suffix = '';
  for (let index = 0; index < SUFFIX_LENGTH; index += 1) {
    suffix += SUFFIX_CHARS[Math.floor(random() * SUFFIX_CHARS.length) % SUFFIX_CHARS.length];
  }
  return suffix;
}

export function makeSlug(name: string, random: () => number = Math.random): string {
  return `${slugBase(name)}-${randomSuffix(random)}`;
}

// A slug as it arrives in a link: checked before any database read.
export function isSlug(value: string): boolean {
  return value.length <= SLUG_MAX && SLUG_PATTERN.test(value);
}
