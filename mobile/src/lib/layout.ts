// Pure helpers for layouts that must hold on a 360-wide phone and on a tablet. No React here, so they
// are tested in __tests__/layout.test.ts.

// The average width of a letter of Manrope bold, as a share of the font size. A little wide on purpose:
// an estimate too small would let a long word be cut in two.
export const BOLD_LETTER_WIDTH = 0.64;

// The font size at which the longest word of `text` fits in `width` points, so a word is never broken
// in the middle ("Électroménag / er"). It stays `size` when the word fits, and never goes under `min`.
// `fontScale` is the text size the user chose in the phone settings (useWindowDimensions().fontScale):
// the phone draws the letters that much bigger, so the size is chosen for the bigger letters.
export function fitWordFontSize(
  text: string,
  width: number,
  size: number,
  min: number,
  letterWidth: number = BOLD_LETTER_WIDTH,
  fontScale: number = 1,
): number {
  const longest = Math.max(0, ...text.split(/\s+/).map((word) => [...word].length));
  if (longest === 0 || width <= 0) return size;
  const scale = fontScale > 0 ? fontScale : 1;
  const fitting = Math.floor(width / (longest * letterWidth * scale));
  return Math.max(min, Math.min(size, fitting));
}

// The line height that keeps the ratio of `lineHeight` to `size` at a new font size.
export function scaledLineHeight(lineHeight: number, size: number, newSize: number): number {
  return Math.round((lineHeight * newSize) / size);
}

// The height of a top photo: its design height, but never more than `share` of the window, so the
// form under it stays in view on a small phone.
export function cappedHeight(height: number, windowHeight: number, share: number): number {
  if (windowHeight <= 0) return height;
  return Math.min(height, Math.round(windowHeight * share));
}

// The side padding of a page: the design padding on a phone, and more on a wide screen (a tablet), so
// the content keeps a readable width of at most `maxWidth` in the middle.
export function pagePadding(windowWidth: number, padding: number, maxWidth: number): number {
  return Math.max(padding, Math.floor((windowWidth - maxWidth) / 2));
}

// A tablet, or a phone turned sideways: from this width the content can be laid out in two columns.
export function isWideScreen(windowWidth: number, wideFrom: number): boolean {
  return windowWidth >= wideFrom;
}

// `items` cut into rows of `columns` items (the last row can be shorter), for a grid built from rows.
export function toRows<T>(items: readonly T[], columns: number): T[][] {
  const size = Math.max(1, Math.floor(columns));
  const rows: T[][] = [];
  for (let start = 0; start < items.length; start += size)
    rows.push(items.slice(start, start + size));
  return rows;
}
