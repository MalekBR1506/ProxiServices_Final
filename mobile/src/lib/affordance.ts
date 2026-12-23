import { minTouchTarget } from './theme';

// What shows that a card or a row can be tapped (docs/design/design-system.md, "Tappable"): a chevron at
// the end, a pressed state, a button role with a label (and a hint when the label alone is not enough),
// and a height of at least 44 pt. The pure parts are here, so they are tested without a screen.

// The chevron points to the end of the line: right in a left-to-right language, left in Arabic.
export function chevronName(isRtl: boolean): 'chevron-right' | 'chevron-left' {
  return isRtl ? 'chevron-left' : 'chevron-right';
}

// The words of the footer line of a card that has buttons of its own (components/ui/DetailFooter).
export const DETAIL_FOOTER_LABEL = 'Voir le détail';

// The smallest height of something that can be tapped.
export const TAPPABLE_MIN_HEIGHT = minTouchTarget;

type Affordance = Readonly<{
  accessibilityRole: 'button';
  accessibilityLabel: string;
  accessibilityHint?: string;
}>;

// The screen reader properties of a tappable card or row. The label is required: a blank one is an
// error in the code, not something to hide. A blank hint is left out.
export function tappableAccessibility(label: string, hint?: string): Affordance {
  if (label.trim() === '') {
    throw new Error('A tappable card or row needs an accessibilityLabel.');
  }
  const cleanHint = hint?.trim();
  return {
    accessibilityRole: 'button',
    accessibilityLabel: label,
    ...(cleanHint ? { accessibilityHint: cleanHint } : {}),
  };
}

// The label a screen reader reads for a row: the title, then the detail when there is one.
export function rowLabel(title: string, subtitle?: string, value?: string): string {
  return [title, subtitle, value].filter((part) => part && part.trim() !== '').join(', ');
}
