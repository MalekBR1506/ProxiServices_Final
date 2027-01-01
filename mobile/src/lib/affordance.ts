import i18n from '@/i18n';

import { minTouchTarget } from './theme';

// What shows that a card or a row can be tapped (docs/design/design-system.md, "Tappable"): a chevron at
// the end, a pressed state, a button role with a label (and a hint when the label alone is not enough),
// and a height of at least 44 pt. The pure parts are here, so they are tested without a screen.

// The chevron points to the end of the line: right in a left-to-right language, left in Arabic.
export function chevronName(isRtl: boolean): 'chevron-right' | 'chevron-left' {
  return isRtl ? 'chevron-left' : 'chevron-right';
}

// The smallest height of something that can be tapped.
export const TAPPABLE_MIN_HEIGHT = minTouchTarget;

type Affordance = Readonly<{
  accessibilityRole: 'button';
  accessibilityLabel: string;
  accessibilityHint?: string;
}>;

// The screen reader properties of a tappable card or row. A label is expected. A blank one (a name that
// comes from data and is empty, for example) must not crash the screen of a user: in development a
// warning names the problem, and the label falls back to a generic word in the language of the app
// ("Ouvrir"). A blank hint is left out.
export function tappableAccessibility(label: string, hint?: string): Affordance {
  const blank = label.trim() === '';
  if (blank && __DEV__) {
    console.warn('A tappable card or row needs an accessibilityLabel.');
  }
  const cleanHint = hint?.trim();
  return {
    accessibilityRole: 'button',
    accessibilityLabel: blank ? i18n.t('buttons.open') : label,
    ...(cleanHint ? { accessibilityHint: cleanHint } : {}),
  };
}

// The label a screen reader reads for a row: the title, then the detail when there is one.
export function rowLabel(title: string, subtitle?: string, value?: string): string {
  return [title, subtitle, value].filter((part) => part && part.trim() !== '').join(', ');
}
