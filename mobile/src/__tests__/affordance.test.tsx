import type { ReactElement } from 'react';

import { PressableCard } from '@/components/ui/PressableCard';
import {
  chevronName,
  rowLabel,
  TAPPABLE_MIN_HEIGHT,
  tappableAccessibility,
} from '@/lib/affordance';

jest.mock('@/components/ui/Card', () => ({ Card: 'Card' }));
jest.mock('@/lib/theme', () => ({
  minTouchTarget: 48,
  useTheme: () => ({
    colors: { textMuted: '#666' },
    spacing: { md: 12 },
  }),
}));

describe('chevronName', () => {
  it('points to the end of the line in both directions', () => {
    expect(chevronName(false)).toBe('chevron-right');
    expect(chevronName(true)).toBe('chevron-left');
  });
});

describe('tappableAccessibility', () => {
  it('is a button with its label', () => {
    expect(tappableAccessibility('Ouvrir la réservation')).toEqual({
      accessibilityRole: 'button',
      accessibilityLabel: 'Ouvrir la réservation',
    });
  });

  it('adds the hint, trimmed, and leaves a blank one out', () => {
    expect(tappableAccessibility('Plomberie', ' Ouvre la liste ').accessibilityHint).toBe(
      'Ouvre la liste',
    );
    expect(tappableAccessibility('Plomberie', '   ')).not.toHaveProperty('accessibilityHint');
  });

  it('refuses a blank label: a button without a name is a bug', () => {
    expect(() => tappableAccessibility('  ')).toThrow(/accessibilityLabel/);
  });
});

describe('the size of a target', () => {
  it('is at least 44 pt', () => {
    expect(TAPPABLE_MIN_HEIGHT).toBeGreaterThanOrEqual(44);
  });
});

describe('rowLabel', () => {
  it('reads the title, the subtitle and the value, without the empty ones', () => {
    expect(rowLabel('Langue', undefined, 'Français')).toBe('Langue, Français');
    expect(rowLabel('Adresse', 'Ben Arous', '')).toBe('Adresse, Ben Arous');
    expect(rowLabel('Profil')).toBe('Profil');
  });
});

describe('PressableCard', () => {
  type CardProps = {
    onPress: () => void;
    accessibilityLabel: string;
    accessibilityHint?: string;
    children: ReactElement<{ children: ReactElement[] }>;
  };

  const render = (extra: { showChevron?: boolean } = {}) => {
    const onPress = jest.fn();
    const card = PressableCard({
      onPress,
      accessibilityLabel: 'Réservation du 4 déc.',
      accessibilityHint: 'Ouvre la réservation',
      children: null,
      ...extra,
    }) as ReactElement<CardProps>;
    return { card, onPress };
  };

  it('passes the press, the label and the hint to the card', () => {
    const { card, onPress } = render();

    card.props.onPress();

    expect(onPress).toHaveBeenCalledTimes(1);
    expect(card.props.accessibilityLabel).toBe('Réservation du 4 déc.');
    expect(card.props.accessibilityHint).toBe('Ouvre la réservation');
  });

  it('shows a chevron by default, and none when it is turned off', () => {
    const withChevron = render().card.props.children.props.children;
    const without = render({ showChevron: false }).card.props.children.props.children;

    expect(withChevron.filter(Boolean)).toHaveLength(2);
    expect(without.filter(Boolean)).toHaveLength(1);
  });
});
