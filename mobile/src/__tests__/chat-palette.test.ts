import { chatPalette } from '@/components/chatbot/chat-palette';
import { darkColors, lightColors, type Colors } from '@/lib/theme';

// The assistant screen follows the app theme: a light screen in light mode, the deep olive screen in
// dark mode. Every text of the screen must be readable (AA, 4.5:1) in both modes. Translucent colours
// are mixed with the colour behind them before measuring.

type Rgb = [number, number, number];

function toRgb(color: string): { rgb: Rgb; alpha: number } {
  if (color.startsWith('#')) {
    const rgb = [1, 3, 5].map((start) => Number.parseInt(color.slice(start, start + 2), 16));
    return { rgb: rgb as Rgb, alpha: 1 };
  }
  const [r, g, b, a] = color
    .replace('rgba(', '')
    .replace(')', '')
    .split(',')
    .map((part) => Number.parseFloat(part));
  return { rgb: [r, g, b], alpha: a };
}

// `color` drawn over `behind` (a plain '#RRGGBB').
function mix(color: string, behind: string): string {
  const top = toRgb(color);
  const bottom = toRgb(behind).rgb;
  const rgb = top.rgb.map((value, index) =>
    Math.round(value * top.alpha + bottom[index] * (1 - top.alpha)),
  );
  return `#${rgb.map((value) => value.toString(16).padStart(2, '0')).join('')}`;
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((start) => {
    const value = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(first: string, second: string): number {
  const [light, dark] = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}

const MODES: [string, Colors, boolean][] = [
  ['light', lightColors, false],
  ['dark', darkColors, true],
];

describe('chatPalette', () => {
  it('is a light screen in light mode and the deep olive screen in dark mode', () => {
    expect(chatPalette(lightColors, false).screen).toBe(lightColors.background);
    expect(chatPalette(darkColors, true).screen).toBe(darkColors.primaryDeep);
  });

  it('keeps the look of dark mode: cream bubble for the client, translucent for the assistant', () => {
    const dark = chatPalette(darkColors, true);
    expect(dark.mineBubble).toBe(lightColors.surface);
    expect(dark.mineText).toBe(lightColors.text);
    expect(dark.botBubble).toBe('rgba(251,248,243,0.12)');
    expect(dark.botText).toBe(lightColors.surface);
  });

  it('uses olive for the client bubble and cream with a line for the assistant in light mode', () => {
    const light = chatPalette(lightColors, false);
    expect(light.mineBubble).toBe(lightColors.primary);
    expect(light.mineText).toBe(lightColors.onPrimary);
    expect(light.botBubble).toBe(lightColors.surface);
    expect(light.botBubbleBorder).toBe(lightColors.line);
    expect(light.inputBorderFocused).toBe(lightColors.primary);
  });

  it.each(MODES)(
    'keeps the send button terracotta when there is text (%s)',
    (_mode, colors, isDark) => {
      const palette = chatPalette(colors, isDark);
      expect(palette.sendBackground).toBe(colors.accent);
      expect(palette.sendIcon).toBe(colors.onAccent);
    },
  );

  it.each(MODES)('makes every text readable, AA 4.5:1 (%s)', (_mode, colors, isDark) => {
    const palette = chatPalette(colors, isDark);
    const screen = palette.screen;
    const pairs: [string, string, string][] = [
      ['title on the screen', palette.title, screen],
      ['subtitle on the screen', palette.subtitle, screen],
      ['"Assistant" label on the screen', palette.label, screen],
      ['back icon on its button', palette.backIcon, mix(palette.backButton, screen)],
      ['client bubble text', palette.mineText, mix(palette.mineBubble, screen)],
      ['assistant bubble text', palette.botText, mix(palette.botBubble, screen)],
      ['quick-reply chip text', palette.chipText, mix(palette.chipBackground, screen)],
      ['typing dots in the assistant bubble', palette.typingDot, mix(palette.botBubble, screen)],
      ['typed text in the input', palette.inputText, mix(palette.inputBackground, screen)],
      ['placeholder in the input', palette.inputPlaceholder, mix(palette.inputBackground, screen)],
      ['send icon on the send button', palette.sendIcon, palette.sendBackground],
      ['provider name on its card', palette.cardText, palette.cardBackground],
      ['provider rating and distance on its card', palette.cardMuted, palette.cardBackground],
      ['provider price on its card', palette.cardPrice, palette.cardBackground],
    ];

    for (const [name, foreground, background] of pairs) {
      const ratio = contrast(mix(foreground, background), background);
      expect({ name, ok: ratio >= 4.5, ratio: Math.round(ratio * 10) / 10 }).toEqual({
        name,
        ok: true,
        ratio: expect.any(Number),
      });
    }
  });

  it.each(MODES)('shows the chip border against the screen (%s)', (_mode, colors, isDark) => {
    const palette = chatPalette(colors, isDark);
    const border = mix(palette.chipBorder, mix(palette.chipBackground, palette.screen));
    expect(contrast(border, palette.screen)).toBeGreaterThanOrEqual(3);
  });

  it.each(MODES)('shows the input border against the screen (%s)', (_mode, colors, isDark) => {
    const palette = chatPalette(colors, isDark);
    const screen = palette.screen;
    // A UI shape needs 3:1 in the focused state; the idle border is decoration (the pill has a fill).
    const focused = mix(palette.inputBorderFocused, mix(palette.inputBackground, screen));
    expect(contrast(focused, mix(palette.inputBackground, screen))).toBeGreaterThanOrEqual(3);
  });
});
