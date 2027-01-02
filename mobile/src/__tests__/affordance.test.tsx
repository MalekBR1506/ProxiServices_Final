import type { ReactElement } from 'react';

import { DetailFooter } from '@/components/ui/DetailFooter';
import { PressableCard } from '@/components/ui/PressableCard';
import {
  chevronName,
  rowLabel,
  TAPPABLE_MIN_HEIGHT,
  tappableAccessibility,
} from '@/lib/affordance';

import fr from '@/i18n/fr.json';

jest.mock('@/components/ui/Card', () => ({ Card: 'Card' }));
jest.mock('@/i18n', () => ({
  __esModule: true,
  default: { t: (key: string) => (key === 'buttons.open' ? 'Ouvrir' : key) },
}));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => (key === 'buttons.seeDetail' ? 'Voir le détail' : key),
  }),
}));
jest.mock('@/lib/theme', () => ({
  minTouchTarget: 48,
  useTheme: () => ({
    colors: { textMuted: '#666', line: '#ccc', accentText: '#9C4524', surfaceAlt: '#eee' },
    typography: { bodyStrong: {} },
    spacing: { md: 12 },
    radius: { thumbnail: 12 },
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

  it('does not crash on a blank label: it warns and falls back to a generic label', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);

    expect(() => tappableAccessibility('  ')).not.toThrow();
    expect(tappableAccessibility('  ').accessibilityLabel).toBe('Ouvrir');
    expect(warn).toHaveBeenCalledWith(expect.stringMatching(/accessibilityLabel/));

    warn.mockRestore();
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

describe('DetailFooter', () => {
  type FooterChild = ReactElement<{
    accessibilityRole?: string;
    accessibilityLabel?: string;
    onPress?: () => void;
    style?: unknown;
    children?: unknown;
  }>;

  const render = () => {
    const onPress = jest.fn();
    const footer = DetailFooter({
      onPress,
      accessibilityLabel: 'Voir le détail de la réservation de Amine',
    }) as ReactElement<{ children: FooterChild[] }>;
    const [hairline, button] = footer.props.children;
    return { onPress, hairline, button };
  };

  it('says "Voir le détail" by default, read with t so it follows the language', () => {
    const { button } = render();
    const text = button.props.children as ReactElement<{ children: unknown }>[];

    expect(text[0]?.props.children).toBe(fr.buttons.seeDetail);
    expect(fr.buttons.seeDetail).toBe('Voir le détail');
  });

  it('is one button that opens the detail, with the label of what it opens', () => {
    const { button, onPress } = render();

    button.props.onPress?.();

    expect(onPress).toHaveBeenCalledTimes(1);
    expect(button.props.accessibilityRole).toBe('button');
    expect(button.props.accessibilityLabel).toBe('Voir le détail de la réservation de Amine');
  });

  it('puts a hairline above the button that a screen reader skips', () => {
    const { hairline } = render();

    expect(hairline.props).toMatchObject({ importantForAccessibility: 'no' });
  });

  it('falls back to a generic label when the label is blank', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    const footer = DetailFooter({ onPress: jest.fn(), accessibilityLabel: ' ' }) as ReactElement<{
      children: FooterChild[];
    }>;

    expect(footer.props.children[1]?.props.accessibilityLabel).toBe('Ouvrir');

    warn.mockRestore();
  });
});
