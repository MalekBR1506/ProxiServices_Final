import i18n from './index';

// A dictionary key, or a key with the values of its placeholders ({{count}}...).
type Entry = string | readonly [key: string, values: Record<string, unknown>];

// Texts for code that is not a React component (validation helpers, lib/ messages). Each property
// reads the current language when it is accessed, so the object keeps its shape (`strings.back`)
// and a language change is seen by the next render. `map` goes from the property to a dictionary key.
export function liveTexts<const M extends Record<string, Entry>>(
  map: M,
): { [K in keyof M]: string } {
  const out = {} as { [K in keyof M]: string };
  for (const name of Object.keys(map) as (keyof M & string)[]) {
    const entry: Entry = map[name];
    Object.defineProperty(out, name, {
      enumerable: true,
      get: () => (typeof entry === 'string' ? i18n.t(entry) : i18n.t(entry[0], entry[1])),
    });
  }
  return out;
}
