import type { ReactElement } from 'react';

import { RankingReasons } from '@/components/search-ranking/RankingReasons';
import {
  MAX_REASONS,
  reasonChips,
  reasonIcons,
  reasonLabels,
} from '@/components/search-ranking/reasons';

// The kit pulls in Reanimated, which needs a native module: only the badge is used here.
jest.mock('@/components/ui', () => ({ Badge: 'Badge' }));

type Child = ReactElement<{ label: string; icon: string; variant: string }>;
const chipsOf = (element: ReactElement<{ children: Child[] }> | null) =>
  element === null ? [] : element.props.children;

describe('reasonChips', () => {
  it('maps the three reasons to a word and an icon in French', () => {
    expect(reasonChips(['near'], 'fr')).toEqual([
      { reason: 'near', label: 'Proche', icon: 'map-pin' },
    ]);
    expect(reasonChips(['top_rated'], 'fr')[0]?.label).toBe('Très bien noté');
    expect(reasonChips(['available_today'], 'fr')[0]?.label).toBe("Dispo aujourd'hui");
  });

  it('keeps at most 2 chips, in a fixed order, whatever the order of the API', () => {
    const chips = reasonChips(['available_today', 'top_rated', 'near'], 'fr');
    expect(MAX_REASONS).toBe(2);
    expect(chips.map((chip) => chip.reason)).toEqual(['near', 'top_rated']);
  });

  it('ignores unknown reasons and duplicates, and an absent or empty list', () => {
    expect(reasonChips(['cheap', 'near', 'near'], 'en').map((c) => c.reason)).toEqual(['near']);
    expect(reasonChips(undefined, 'fr')).toEqual([]);
    expect(reasonChips(null, 'fr')).toEqual([]);
    expect(reasonChips([], 'fr')).toEqual([]);
  });

  it('has a word and an icon for every reason in the three languages', () => {
    for (const locale of ['fr', 'ar', 'en'] as const) {
      for (const reason of ['near', 'top_rated', 'available_today'] as const) {
        expect(reasonLabels[locale][reason].length).toBeGreaterThan(0);
        expect(reasonIcons[reason].length).toBeGreaterThan(0);
      }
    }
    for (const reason of ['near', 'top_rated', 'available_today'] as const) {
      expect(reasonLabels.ar[reason]).toMatch(/[\u0600-\u06FF]/);
      expect(reasonLabels.ar[reason]).not.toMatch(/[A-Za-z]/);
    }
  });

  it('uses different words per language', () => {
    expect(reasonChips(['top_rated'], 'en')[0]?.label).toBe('Top rated');
    expect(reasonChips(['top_rated'], 'ar')[0]?.label).toBe('تقييم ممتاز');
  });
});

describe('RankingReasons', () => {
  it('draws nothing without reasons', () => {
    expect(RankingReasons({ reasons: undefined, locale: 'fr' })).toBeNull();
    expect(RankingReasons({ reasons: ['unknown'], locale: 'fr' })).toBeNull();
  });

  it('draws one neutral badge with an icon and a word per chip, 2 at most', () => {
    const element = RankingReasons({
      reasons: ['near', 'top_rated', 'available_today'],
      locale: 'fr',
    }) as ReactElement<{ children: Child[] }> | null;

    const badges = chipsOf(element);
    expect(badges).toHaveLength(2);
    expect(badges.map((badge) => badge.props.label)).toEqual(['Proche', 'Très bien noté']);
    expect(badges.map((badge) => badge.props.icon)).toEqual(['map-pin', 'star']);
    expect(badges.every((badge) => badge.props.variant === 'neutral')).toBe(true);
  });
});
