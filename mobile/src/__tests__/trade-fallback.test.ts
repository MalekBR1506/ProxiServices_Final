import { tradeFallbackColors, tradeIconName } from '@/components/home/trade-fallback';
import { tradePhoto } from '@/components/home/trade-photos';
import { darkColors, home, lightColors } from '@/lib/theme';

describe('tradePhoto', () => {
  it('gives the bundled photo of a known slug', () => {
    expect(tradePhoto('plumbing')).not.toBeNull();
    expect(tradePhoto('locksmith')).not.toBeNull();
  });

  it('gives null for a trade without a photo, so the card shows its icon', () => {
    expect(tradePhoto('ironwork')).toBeNull();
    expect(tradePhoto('gardening')).toBeNull();
    expect(tradePhoto('')).toBeNull();
    expect(tradePhoto('constructor')).toBeNull();
  });
});

describe('tradeIconName', () => {
  it('keeps the icons that the seed gives, which are Ionicons names', () => {
    for (const icon of ['water', 'flash', 'hammer', 'leaf', 'build', 'flame', 'radio', 'cube']) {
      expect(tradeIconName(icon)).toBe(icon);
    }
  });

  it('gives null, and does not crash, for a missing or unknown icon', () => {
    expect(tradeIconName(undefined)).toBeNull();
    expect(tradeIconName(null)).toBeNull();
    expect(tradeIconName('')).toBeNull();
    expect(tradeIconName('not-an-icon')).toBeNull();
    expect(tradeIconName('constructor')).toBeNull();
    expect(tradeIconName('toString')).toBeNull();
  });
});

// WCAG contrast of the name and the count of the trade card over the fallback colour AND the dark
// gradient (home.trades.shade), at the top edge of the text, which is where the gradient is lightest.
function channel(value: number): number {
  const c = value / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}
function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function luminance([r, g, b]: [number, number, number]): number {
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}
function contrast(a: [number, number, number], b: [number, number, number]): number {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
}

// 'linear-gradient(180deg, rgba(24,19,14,0) 38%, rgba(24,19,14,0.86) 100%)': the colour, where it starts
// and the opacity at the bottom.
function gradient(shade: string) {
  const match = /rgba\((\d+),(\d+),(\d+),0\) (\d+)%, rgba\(\d+,\d+,\d+,([\d.]+)\) 100%/.exec(shade);
  if (!match) throw new Error('unexpected gradient');
  return {
    color: [Number(match[1]), Number(match[2]), Number(match[3])] as [number, number, number],
    start: Number(match[4]) / 100,
    end: Number(match[5]),
  };
}

function under(background: string, y: number): [number, number, number] {
  const { trades } = home;
  const { color, start, end } = gradient(trades.shade);
  const t = Math.max(0, (y / trades.cardHeight - start) / (1 - start));
  const alpha = end * t;
  const base = rgb(background);
  return [0, 1, 2].map((i) => alpha * color[i] + (1 - alpha) * base[i]) as [number, number, number];
}

describe('the text of a trade card without a photo', () => {
  const { trades } = home;
  // The block of text grows from the bottom: name (1 or 2 lines), a gap, count (1 or 2 lines).
  const layouts = [1, 2].flatMap((nameLines) =>
    [1, 2].map((countLines) => {
      const nameHeight = nameLines * trades.nameLineHeight;
      const countHeight = countLines * trades.countLineHeight;
      const top =
        trades.cardHeight - trades.textPadding - nameHeight - trades.textGap - countHeight;
      return { nameTop: top, countTop: top + nameHeight + trades.textGap };
    }),
  );

  it.each([
    ['light', lightColors, false],
    ['dark', darkColors, true],
  ] as const)('is readable in %s mode (4.5:1 or more)', (_mode, colors, isDark) => {
    const { background } = tradeFallbackColors(colors, isDark);
    for (const { nameTop, countTop } of layouts) {
      expect(contrast(rgb(home.onDark), under(background, nameTop))).toBeGreaterThanOrEqual(4.5);
      expect(contrast(rgb(home.hero.greeting), under(background, countTop))).toBeGreaterThanOrEqual(
        4.5,
      );
    }
  });

  it('keeps the icon visible on its tile (3:1 or more) in both modes', () => {
    for (const [colors, isDark] of [
      [lightColors, false],
      [darkColors, true],
    ] as const) {
      const { background, icon } = tradeFallbackColors(colors, isDark);
      expect(contrast(rgb(icon), rgb(background))).toBeGreaterThanOrEqual(3);
    }
  });

  it('is not the near-black tile of a card with a photo', () => {
    expect(tradeFallbackColors(lightColors, false).background).not.toBe(lightColors.primaryDeep);
    expect(tradeFallbackColors(darkColors, true).background).not.toBe(darkColors.primaryDeep);
  });

  it('would fail in dark mode with the olive of the theme (why the dark tile is different)', () => {
    const worst = layouts[layouts.length - 1].nameTop;
    expect(contrast(rgb(home.onDark), under(darkColors.primary, worst))).toBeLessThan(4.5);
  });
});
