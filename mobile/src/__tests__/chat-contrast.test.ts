import { chatPalette } from '@/components/chatbot/chat-palette';
import { darkColors, lightColors, withAlpha } from '@/lib/theme';

// The chat screen builds its own palette (chat-palette.ts), with transparent cream layers on the deep olive
// of dark mode. Every text pair of it must pass AA (4.5:1) in both modes, so a change of a token or of an
// opacity cannot make the conversation unreadable.

function channel(hex: string, start: number): number {
  const value = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
  return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  return 0.2126 * channel(hex, 1) + 0.7152 * channel(hex, 3) + 0.0722 * channel(hex, 5);
}

function contrast(first: string, second: string): number {
  const [light, dark] = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}

// What the eye sees: a colour (hex, or rgba from withAlpha) laid over a solid colour.
function flatten(colour: string, background: string): string {
  const match = /^rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)$/.exec(colour);
  if (!match) return colour;
  const [red, green, blue, opacity] = [match[1], match[2], match[3], match[4]].map(Number);
  const mixed = [red, green, blue].map((front, index) => {
    const back = Number.parseInt(background.slice(1 + index * 2, 3 + index * 2), 16);
    return Math.round(front * opacity + back * (1 - opacity))
      .toString(16)
      .padStart(2, '0');
  });
  return `#${mixed.join('')}`;
}

const MODES = [
  ['light', false, lightColors],
  ['dark', true, darkColors],
] as const;

describe.each(MODES)('chat palette, %s mode', (_mode, isDark, colors) => {
  const palette = chatPalette(colors, isDark);
  const screen = flatten(palette.screen, colors.background);
  const on = (layer: string) => flatten(layer, screen);

  it('shows the title and the subtitle on the screen', () => {
    expect(contrast(palette.title, screen)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(palette.subtitle, screen)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(palette.label, screen)).toBeGreaterThanOrEqual(4.5);
  });

  it('shows the text of both bubbles', () => {
    expect(contrast(palette.mineText, on(palette.mineBubble))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(palette.botText, on(palette.botBubble))).toBeGreaterThanOrEqual(4.5);
  });

  it('shows the quick replies and the provider cards', () => {
    expect(contrast(palette.chipText, on(palette.chipBackground))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(palette.cardText, on(palette.cardBackground))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(palette.cardMuted, on(palette.cardBackground))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(palette.cardPrice, on(palette.cardBackground))).toBeGreaterThanOrEqual(4.5);
  });

  it('shows what is typed and the placeholder in the input', () => {
    expect(contrast(palette.inputText, on(palette.inputBackground))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(palette.inputPlaceholder, on(palette.inputBackground))).toBeGreaterThanOrEqual(
      4.5,
    );
  });

  it('shows the send icon, and the icons at 3:1 (the disabled send button is exempt from AA)', () => {
    expect(contrast(palette.sendIcon, on(palette.sendBackground))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(palette.backIcon, on(palette.backButton))).toBeGreaterThanOrEqual(3);
    expect(contrast(palette.typingDot, on(palette.botBubble))).toBeGreaterThanOrEqual(3);
  });
});

it('flattens a transparent colour over its background', () => {
  expect(flatten(withAlpha('#FFFFFF', 0.5), '#000000')).toBe('#808080');
  expect(flatten('#123456', '#000000')).toBe('#123456');
});
