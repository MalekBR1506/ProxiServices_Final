import { Children, isValidElement, type ReactElement, type ReactNode } from 'react';
import { I18nManager, Pressable, View } from 'react-native';

import { ListRow } from '@/components/ui/ListRow';
import { PressableCard } from '@/components/ui/PressableCard';

// Roles, labels, hints and the chevron of PressableCard and ListRow (the "tappable" rules of the design
// skill). jest has no renderer here: the components are plain functions that return elements, so the tests
// call them and read the elements, like affordance.test.tsx does.

jest.mock('@/components/ui/Card', () => ({ Card: 'Card' }));
jest.mock('@/lib/theme', () => ({
  minTouchTarget: 48,
  useTheme: () => ({
    colors: { textMuted: '#666', text: '#111', primary: '#050', surfaceAlt: '#EEE' },
    typography: { bodyStrong: {}, small: {}, body: {} },
    spacing: { xs: 4, sm: 8, md: 12 },
    radius: { thumbnail: 12 },
  }),
}));

type AnyProps = Record<string, unknown>;

// Every element of the tree, depth first.
function walk(node: ReactNode, found: ReactElement<AnyProps>[] = []): ReactElement<AnyProps>[] {
  Children.forEach(node, (child) => {
    if (!isValidElement<AnyProps>(child)) return;
    found.push(child);
    walk(child.props.children as ReactNode, found);
  });
  return found;
}

// The Feather icons of a tree (they are the only elements with a `name` prop).
const icons = (tree: ReactNode) =>
  walk(tree).filter((element) => typeof element.props.name === 'string');
const chevrons = (tree: ReactNode) =>
  icons(tree).filter((element) => String(element.props.name).startsWith('chevron'));

function withRtl<T>(isRtl: boolean, run: () => T): T {
  const previous = I18nManager.isRTL;
  Object.defineProperty(I18nManager, 'isRTL', { value: isRtl, configurable: true });
  try {
    return run();
  } finally {
    Object.defineProperty(I18nManager, 'isRTL', { value: previous, configurable: true });
  }
}

describe('PressableCard', () => {
  const card = (extra: Partial<Parameters<typeof PressableCard>[0]> = {}) =>
    PressableCard({
      onPress: jest.fn(),
      accessibilityLabel: 'Réservation du 4 déc.',
      children: null,
      ...extra,
    }) as ReactElement<AnyProps>;

  it('gives its label and its hint to the card, which is the button', () => {
    const element = card({ accessibilityHint: 'Ouvre la réservation' });
    expect(element.props.accessibilityLabel).toBe('Réservation du 4 déc.');
    expect(element.props.accessibilityHint).toBe('Ouvre la réservation');
    expect(typeof element.props.onPress).toBe('function');
  });

  it('has no hint when none is given', () => {
    expect(card().props.accessibilityHint).toBeUndefined();
  });

  it('points the chevron to the right in a left-to-right language', () => {
    const [chevron] = withRtl(false, () => chevrons(card()));
    expect(chevron.props.name).toBe('chevron-right');
  });

  it('points the chevron to the left in Arabic (right to left)', () => {
    const [chevron] = withRtl(true, () => chevrons(card()));
    expect(chevron.props.name).toBe('chevron-left');
  });

  it('hides the chevron from screen readers (the card already says it is a button)', () => {
    const [chevron] = chevrons(card());
    const wrapper = walk(card()).find(
      (element) => element.props.accessibilityElementsHidden === true,
    );
    expect(chevron).toBeDefined();
    expect(wrapper?.props.importantForAccessibility).toBe('no-hide-descendants');
  });

  it('has no chevron when it is turned off', () => {
    expect(chevrons(card({ showChevron: false }))).toHaveLength(0);
  });
});

describe('ListRow, tappable', () => {
  const row = (extra: Partial<Parameters<typeof ListRow>[0]> = {}) =>
    ListRow({
      title: 'Langue',
      value: 'Français',
      onPress: jest.fn(),
      ...extra,
    }) as ReactElement<AnyProps>;

  it('is a Pressable with the role button', () => {
    const element = row();
    expect(element.type).toBe(Pressable);
    expect(element.props.accessibilityRole).toBe('button');
  });

  it('reads the title, the subtitle and the value as its label', () => {
    expect(row({ subtitle: 'Choisir la langue' }).props.accessibilityLabel).toBe(
      'Langue, Choisir la langue, Français',
    );
    expect(row({ value: undefined }).props.accessibilityLabel).toBe('Langue');
  });

  it('gives the hint, trimmed, and leaves a blank one out', () => {
    expect(row({ accessibilityHint: ' Ouvre la liste ' }).props.accessibilityHint).toBe(
      'Ouvre la liste',
    );
    expect(row({ accessibilityHint: '  ' })).not.toHaveProperty('props.accessibilityHint');
    expect(row().props.accessibilityHint).toBeUndefined();
  });

  it('shows a chevron to the right, or to the left in Arabic', () => {
    expect(withRtl(false, () => chevrons(row()))[0].props.name).toBe('chevron-right');
    expect(withRtl(true, () => chevrons(row()))[0].props.name).toBe('chevron-left');
  });

  it('is at least 44 pt high and changes colour when pressed', () => {
    const style = row().props.style as (state: { pressed: boolean }) => unknown[];
    const idle = style({ pressed: false });
    const pressed = style({ pressed: true });
    expect(idle[0]).toMatchObject({ minHeight: 48 });
    expect(pressed[1]).toEqual({ backgroundColor: '#EEE' });
    expect(idle[1]).toBeNull();
  });

  it('calls onPress', () => {
    const onPress = jest.fn();
    (row({ onPress }).props.onPress as () => void)();
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

describe('ListRow, information only', () => {
  const info = () => ListRow({ title: 'Ville', value: 'Tunis' }) as ReactElement<AnyProps>;

  it('is a plain View: no button role, no press, no chevron', () => {
    const element = info();
    expect(element.type).toBe(View);
    expect(element.props.accessibilityRole).toBeUndefined();
    expect(element.props.onPress).toBeUndefined();
    expect(chevrons(info())).toHaveLength(0);
  });

  it('is one element for a screen reader, with the same label as a tappable row', () => {
    expect(info().props.accessible).toBe(true);
    expect(info().props.accessibilityLabel).toBe('Ville, Tunis');
  });

  it('has no pressed style', () => {
    expect(typeof info().props.style).not.toBe('function');
  });
});
