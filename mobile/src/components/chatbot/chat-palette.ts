import { lightColors, withAlpha, type Colors } from '@/lib/theme';

// The colours of the assistant screen. Design decision (design owner): the screen follows the app
// theme. Light mode is a light screen (sand, olive and cream bubbles); dark mode keeps the deep olive
// look of docs/design/screens/09-assistant.png. Only existing tokens, nothing new.
export type ChatPalette = {
  screen: string;
  title: string;
  subtitle: string;
  // The round back button and the "Assistant" label in the header.
  backButton: string;
  backButtonBorder: string;
  backIcon: string;
  label: string;
  labelDot: string;
  // The thin line under the top bar once the large title has collapsed into it.
  barDivider: string;
  // The two kinds of bubble.
  mineBubble: string;
  mineText: string;
  botBubble: string;
  botBubbleBorder: string;
  botText: string;
  // The quick-reply chips under the last answer, and the dots of the typing indicator (shown in an
  // assistant bubble).
  chipBackground: string;
  chipBorder: string;
  chipText: string;
  typingDot: string;
  // The provider cards under an answer: cream in both modes (like the design), ink and olive text.
  cardBackground: string;
  cardBorder: string;
  cardText: string;
  cardMuted: string;
  cardPrice: string;
  // The input pill.
  inputBackground: string;
  inputBorder: string;
  inputBorderFocused: string;
  inputText: string;
  inputPlaceholder: string;
  inputSelection: string;
  // The round send button.
  sendBackground: string;
  sendIcon: string;
  sendDisabledBackground: string;
  sendDisabledIcon: string;
};

export function chatPalette(colors: Colors, isDark: boolean): ChatPalette {
  if (!isDark) {
    return {
      screen: colors.background,
      title: colors.text,
      subtitle: colors.textMuted,
      backButton: colors.surface,
      backButtonBorder: colors.line,
      backIcon: colors.text,
      label: colors.textMuted,
      labelDot: colors.textMuted,
      barDivider: colors.line,
      mineBubble: colors.primary,
      mineText: colors.onPrimary,
      botBubble: colors.surface,
      botBubbleBorder: colors.line,
      botText: colors.text,
      chipBackground: colors.surface,
      chipBorder: colors.primary,
      chipText: colors.text,
      typingDot: colors.textMuted,
      cardBackground: colors.surface,
      cardBorder: colors.line,
      cardText: colors.text,
      cardMuted: colors.textMuted,
      cardPrice: colors.accentText,
      inputBackground: colors.surface,
      inputBorder: colors.line,
      inputBorderFocused: colors.primary,
      inputText: colors.text,
      inputPlaceholder: colors.textMuted,
      inputSelection: colors.primary,
      sendBackground: colors.accent,
      sendIcon: colors.onAccent,
      sendDisabledBackground: colors.disabled,
      sendDisabledIcon: colors.onPrimary,
    };
  }

  // Dark mode: the deep olive look, built with the light palette like the other deep olive blocks.
  return {
    screen: colors.primaryDeep,
    title: lightColors.surface,
    subtitle: colors.onDarkMuted,
    backButton: lightColors.background,
    backButtonBorder: lightColors.background,
    backIcon: lightColors.text,
    label: colors.onDarkMuted,
    labelDot: withAlpha(lightColors.surface, 0.6),
    barDivider: withAlpha(lightColors.surface, 0.2),
    mineBubble: lightColors.surface,
    mineText: lightColors.text,
    botBubble: withAlpha(lightColors.surface, 0.12),
    botBubbleBorder: withAlpha(lightColors.surface, 0.2),
    botText: lightColors.surface,
    chipBackground: withAlpha(lightColors.surface, 0.12),
    chipBorder: withAlpha(lightColors.surface, 0.5),
    chipText: lightColors.surface,
    typingDot: colors.onDarkMuted,
    cardBackground: lightColors.surface,
    cardBorder: lightColors.surface,
    cardText: lightColors.text,
    cardMuted: lightColors.textMuted,
    cardPrice: lightColors.accentText,
    inputBackground: withAlpha(lightColors.surface, 0.12),
    inputBorder: withAlpha(lightColors.surface, 0.25),
    inputBorderFocused: withAlpha(lightColors.surface, 0.6),
    inputText: lightColors.surface,
    inputPlaceholder: colors.onDarkMuted,
    inputSelection: lightColors.surface,
    sendBackground: colors.accent,
    sendIcon: colors.onAccent,
    sendDisabledBackground: withAlpha(lightColors.surface, 0.2),
    sendDisabledIcon: colors.onDarkMuted,
  };
}
