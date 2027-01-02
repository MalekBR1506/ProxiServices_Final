import { Children, isValidElement, type ReactElement, type ReactNode } from 'react';

import { DeleteAccountRow } from '@/components/account/DeleteAccountRow';
import { deleteStrings } from '@/components/account/strings';
import { ProviderSkeleton } from '@/components/provider/ProviderSkeleton';
import { RecentSearches } from '@/components/search/RecentSearches';
import { searchScreenStrings } from '@/components/search/screen-strings';

// The rows and skeletons that now use the shared components of #132 (ListRow) and #87 (Skeleton).
// jest has no renderer here: the components are called as functions and their elements are read, like
// pressable-roles.test.tsx does.

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('@/components/ui', () => ({
  ListRow: 'ListRow',
  Skeleton: 'Skeleton',
  SkeletonBlock: 'SkeletonBlock',
}));
jest.mock('@/lib/theme', () => ({
  avatar: { sizes: { xl: 96 }, archBottomRadius: 12 },
  minTouchTarget: 48,
  useTheme: () => ({
    colors: { error: '#B00', textMuted: '#666', accentText: '#A50' },
    typography: { bodyStrong: {}, body: {} },
    spacing: { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 },
    radius: { full: 999, thumbnail: 12 },
    statRow: { paddingVertical: 18 },
    search: { screen: { toggleMarginTop: 12, countFontSize: 14, iconSize: 18 } },
  }),
}));

type AnyProps = Record<string, unknown>;

function walk(node: ReactNode, found: ReactElement<AnyProps>[] = []): ReactElement<AnyProps>[] {
  Children.forEach(node, (child) => {
    if (!isValidElement<AnyProps>(child)) return;
    found.push(child);
    walk(child.props.children as ReactNode, found);
  });
  return found;
}

beforeEach(() => mockPush.mockClear());

describe('DeleteAccountRow', () => {
  it('is a ListRow that opens the delete screen', () => {
    const row = DeleteAccountRow() as ReactElement<AnyProps>;
    expect(row.type).toBe('ListRow');
    expect(row.props.title).toBe(deleteStrings.row);
    (row.props.onPress as () => void)();
    expect(mockPush).toHaveBeenCalledWith('/delete-account');
  });
});

describe('RecentSearches', () => {
  const text = searchScreenStrings.fr;

  it('shows one ListRow per search, with a hint, and searches it again on a tap', () => {
    const onSelect = jest.fn();
    const tree = RecentSearches({
      items: ['plombier', 'peintre'],
      text,
      onSelect,
      onClear: jest.fn(),
    });
    const rows = walk(tree).filter((element) => element.type === 'ListRow');
    expect(rows.map((row) => row.props.title)).toEqual(['plombier', 'peintre']);
    expect(rows[0].props.accessibilityHint).toBe(text.recentHint);
    (rows[1].props.onPress as () => void)();
    expect(onSelect).toHaveBeenCalledWith('peintre');
  });

  it('shows nothing without a recent search', () => {
    expect(RecentSearches({ items: [], text, onSelect: jest.fn(), onClear: jest.fn() })).toBeNull();
  });
});

describe('ProviderSkeleton', () => {
  it('is one Skeleton with the label, holding blocks only', () => {
    const tree = ProviderSkeleton({ label: 'Chargement de l’artisan' }) as ReactElement<AnyProps>;
    expect(tree.type).toBe('Skeleton');
    expect(tree.props.label).toBe('Chargement de l’artisan');
    const elements = walk(tree.props.children as ReactNode);
    expect(elements.filter((element) => element.type === 'Skeleton')).toHaveLength(0);
    // Avatar, badge, name, area, 3 stats, heading + 3 lines, heading + 3 rows of 2.
    expect(elements.filter((element) => element.type === 'SkeletonBlock')).toHaveLength(18);
  });
});

describe('the new texts', () => {
  it('has the hint of the recent searches in the three languages', () => {
    for (const language of ['fr', 'ar', 'en'] as const) {
      expect(searchScreenStrings[language].recentHint.length).toBeGreaterThan(0);
    }
  });
});
