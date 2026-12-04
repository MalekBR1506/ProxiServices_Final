import { MAX_QUERY_LENGTH } from './filters';

// The last searches the user made (the text typed in the search field), newest first. These are the
// pure rules; the storage is in useRecentSearches.ts.
export const MAX_RECENT = 5;
export const RECENT_KEY = 'proxiservice.recentSearches';

// The search as it is saved: cut at 100 characters, trimmed. '' means nothing to save.
export function cleanSearch(text: string): string {
  return text.slice(0, MAX_QUERY_LENGTH).trim();
}

// The list with `text` first. A search already in the list (same text, whatever the case) moves to
// the top with the way it was typed last, and only the newest MAX_RECENT are kept.
export function addRecent(list: readonly string[], text: string): string[] {
  const search = cleanSearch(text);
  if (search === '') return [...list];
  const key = search.toLowerCase();
  const others = list.filter((item) => item.toLowerCase() !== key);
  return [search, ...others].slice(0, MAX_RECENT);
}

// What was stored, or [] when it is missing or damaged: anything that is not a JSON list is ignored,
// and so are the items that are not text. The list is cleaned the same way as a new one.
export function parseRecent(raw: string | null): string[] {
  if (raw === null) return [];
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(data)) return [];
  const texts = data.filter((item): item is string => typeof item === 'string');
  // Oldest first, so that the saved order (newest first) is kept by addRecent.
  return texts.reduceRight<string[]>((list, text) => addRecent(list, text), []);
}
