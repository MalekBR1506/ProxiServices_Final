import {
  BOLD_LETTER_WIDTH,
  cappedHeight,
  fitWordFontSize,
  pagePadding,
  scaledLineHeight,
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
