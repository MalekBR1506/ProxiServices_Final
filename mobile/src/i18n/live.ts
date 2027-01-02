import type { TFunction } from 'i18next';

import i18n from './index';

// A dictionary key, or a key with the values of its placeholders ({{count}}...).
type Entry = string | readonly [key: string, values: Record<string, unknown>];

function read(t: TFunction, entry: Entry): string {
  return typeof entry === 'string' ? t(entry) : t(entry[0], entry[1]);
}

// How a helper reads one text. A component passes the `t` of useTranslation(), so that React Compiler
// sees the language change; other code uses `appT`, the current language of the app.
export type Translate = TFunction;
export const appT: Translate = i18n.t;

// The same texts for a React component, read with the `t` of useTranslation():
//   const { t } = useTranslation();
//   const s = textsWith(t, deleteKeys);
// React Compiler keeps a JSX element that only reads a module object (a `liveTexts` one) from the
// first render, so it would keep the old language. Built from `t`, the texts change with it.
export function textsWith<const M extends Record<string, Entry>>(
  t: TFunction,
  map: M,
): { [K in keyof M]: string } {
  const out = {} as { [K in keyof M]: string };
  for (const name of Object.keys(map) as (keyof M & string)[]) out[name] = read(t, map[name]);
  return out;
}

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
