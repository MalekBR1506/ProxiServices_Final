import {
  BOLD_LETTER_WIDTH,
  cappedHeight,
  fitWordFontSize,
  isWideScreen,
  pagePadding,
  scaledLineHeight,
  toRows,
} from '@/lib/layout';
import { home } from '@/lib/theme';

const { trades } = home;
// The room for the name on a trade card of the home rail.
const CARD_TEXT_WIDTH = trades.cardWidth - trades.textPadding * 2;
const fitCard = (name: string) =>
  fitWordFontSize(name, CARD_TEXT_WIDTH, trades.nameFontSize, trades.nameMinFontSize);

describe('fitWordFontSize', () => {
  it('makes "Électroménager" smaller, so the word fits on one line of the card', () => {
    const size = fitCard('Électroménager');

    expect(size).toBeLessThan(trades.nameFontSize);
    expect(size).toBeGreaterThanOrEqual(trades.nameMinFontSize);
    expect('Électroménager'.length * size * BOLD_LETTER_WIDTH).toBeLessThanOrEqual(CARD_TEXT_WIDTH);
  });

  it('keeps the design size for the names whose words already fit', () => {
    for (const name of [
      'Plomberie',
      'Peinture',
      'Nettoyage',
      'Painting',
      'تنظيف',
      'أجهزة منزلية',
    ]) {
      expect(fitCard(name)).toBe(trades.nameFontSize);
    }
  });

  it('looks at the longest word only: a long name of short words wraps on two lines', () => {
    expect(fitCard('Réparation de climatiseur')).toBe(fitCard('climatiseur'));
  });

  it('counts an accented letter as one letter', () => {
    expect(fitWordFontSize('ééééé', 100, 20, 10, 1)).toBe(20);
    expect(fitWordFontSize('éééééé', 100, 20, 10, 1)).toBe(16);
  });

  it('chooses a smaller size when the phone draws the text bigger (font scale 1.3)', () => {
    const scaled = fitWordFontSize(
      'Électroménager',
      CARD_TEXT_WIDTH,
      trades.nameFontSize,
      1,
      BOLD_LETTER_WIDTH,
      1.3,
    );
    expect(scaled).toBeLessThan(fitCard('Électroménager'));
    expect('Électroménager'.length * scaled * 1.3 * BOLD_LETTER_WIDTH).toBeLessThanOrEqual(
      CARD_TEXT_WIDTH,
    );
    // A scale of 1, or no usable scale, changes nothing.
    expect(fitWordFontSize('Électroménager', CARD_TEXT_WIDTH, 15, 1, BOLD_LETTER_WIDTH, 1)).toBe(
      fitWordFontSize('Électroménager', CARD_TEXT_WIDTH, 15, 1),
    );
    expect(fitWordFontSize('Électroménager', CARD_TEXT_WIDTH, 15, 1, BOLD_LETTER_WIDTH, 0)).toBe(
      fitWordFontSize('Électroménager', CARD_TEXT_WIDTH, 15, 1),
    );
  });

  it('never goes under the minimum, and keeps the size for an empty text or no room', () => {
    expect(fitWordFontSize('a'.repeat(60), CARD_TEXT_WIDTH, 15, 12)).toBe(12);
    expect(fitWordFontSize('', CARD_TEXT_WIDTH, 15, 12)).toBe(15);
    expect(fitWordFontSize('  ', CARD_TEXT_WIDTH, 15, 12)).toBe(15);
    expect(fitWordFontSize('Électroménager', 0, 15, 12)).toBe(15);
  });
});

describe('scaledLineHeight', () => {
  it('keeps the ratio of the design', () => {
    expect(scaledLineHeight(19, 15, 15)).toBe(19);
    expect(scaledLineHeight(19, 15, 12)).toBe(15);
  });
});

describe('cappedHeight', () => {
  it('keeps the design height on a tall phone', () => {
    expect(cappedHeight(330, 900, 0.4)).toBe(330);
  });

  it('is a share of the window on a small phone', () => {
    expect(cappedHeight(330, 640, 0.4)).toBe(256);
  });

  it('keeps the design height before the window is measured', () => {
    expect(cappedHeight(330, 0, 0.4)).toBe(330);
  });
});

describe('pagePadding', () => {
  it('is the design padding on a 360-wide phone and on a large phone', () => {
    expect(pagePadding(360, 22, 640)).toBe(22);
    expect(pagePadding(430, 22, 640)).toBe(22);
  });

  it('centres the content on a tablet, at most the readable width', () => {
    expect(pagePadding(768, 22, 640)).toBe(64);
    expect(768 - pagePadding(768, 22, 640) * 2).toBe(640);
    expect(pagePadding(1024, 22, 640)).toBe(192);
  });
});

describe('isWideScreen', () => {
  it('is false on phones, true on tablets (the services of a provider in two columns)', () => {
    expect(isWideScreen(360, 600)).toBe(false);
    expect(isWideScreen(430, 600)).toBe(false);
    expect(isWideScreen(600, 600)).toBe(true);
    expect(isWideScreen(820, 600)).toBe(true);
  });
});

describe('toRows', () => {
  it('cuts the list in rows of two, the last one shorter when the count is odd', () => {
    expect(toRows(['a', 'b', 'c'], 2)).toEqual([['a', 'b'], ['c']]);
    expect(toRows(['a', 'b', 'c', 'd'], 2)).toEqual([
      ['a', 'b'],
      ['c', 'd'],
    ]);
  });

  it('gives one item per row on a phone, as before', () => {
    expect(toRows(['a', 'b'], 1)).toEqual([['a'], ['b']]);
  });

  it('is empty for no item, and never uses less than one column', () => {
    expect(toRows([], 2)).toEqual([]);
    expect(toRows(['a', 'b'], 0)).toEqual([['a'], ['b']]);
  });
});
