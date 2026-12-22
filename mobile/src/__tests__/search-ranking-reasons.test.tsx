import { createInstance } from 'i18next';
import type { ReactElement } from 'react';

import { RankingReasons } from '@/components/search-ranking/RankingReasons';
import {
  MAX_REASONS,
  reasonChips,
  reasonIcons,
  reasonKeys,
} from '@/components/search-ranking/reasons';
import ar from '@/i18n/ar.json';
import en from '@/i18n/en.json';
import fr from '@/i18n/fr.json';

// The words come from the dictionaries: a real i18next instance whose language the tests choose.
const mockI18n = createInstance();
void mockI18n.init({
  lng: 'fr',
  fallbackLng: 'fr',
  resources: { fr: { translation: fr }, en: { translation: en }, ar: { translation: ar } },
});
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: mockI18n.t.bind(mockI18n) }) }));

// The kit pulls in Reanimated, which needs a native module: only the badge is used here.
jest.mock('@/components/ui', () => ({ Badge: 'Badge' }));

type Child = ReactElement<{ label: string; icon: string; variant: string }>;
const chipsOf = (element: ReactElement<{ children: Child[] }> | null) =>
  element === null ? [] : element.props.children;

describe('reasonChips', () => {
  it('maps the three reasons to a key and an icon', () => {
    expect(reasonChips(['near'])).toEqual([
      { reason: 'near', labelKey: 'search.ranking.near', icon: 'map-pin' },
    ]);
    expect(reasonChips(['top_rated'])[0]?.labelKey).toBe('search.ranking.topRated');
    expect(reasonChips(['available_today'])[0]?.labelKey).toBe('search.ranking.availableToday');
  });

  it('keeps at most 2 chips, in a fixed order, whatever the order of the API', () => {
    const chips = reasonChips(['available_today', 'top_rated', 'near']);
    expect(MAX_REASONS).toBe(2);
    expect(chips.map((chip) => chip.reason)).toEqual(['near', 'top_rated']);
  });

  it('ignores unknown reasons and duplicates, and an absent or empty list', () => {
    expect(reasonChips(['cheap', 'near', 'near']).map((c) => c.reason)).toEqual(['near']);
    expect(reasonChips(undefined)).toEqual([]);
    expect(reasonChips(null)).toEqual([]);
    expect(reasonChips([])).toEqual([]);
  });
});

describe('the words of the reasons', () => {
  const reasons = ['near', 'top_rated', 'available_today'] as const;

  it('exist in the three dictionaries, with an icon for each reason', () => {
    for (const dictionary of [fr, ar, en]) {
      for (const reason of reasons) {
        const key = reasonKeys[reason].replace('search.ranking.', '');
        const text = (dictionary.search.ranking as Record<string, string>)[key];
        expect(typeof text).toBe('string');
        expect(text.length).toBeGreaterThan(0);
      }
    }
    for (const reason of reasons) expect(reasonIcons[reason].length).toBeGreaterThan(0);
  });

  it('are Arabic letters in ar.json, and different in each language', () => {
    for (const text of Object.values(ar.search.ranking)) {
      expect(text).toMatch(/[\u0600-\u06FF]/);
      expect(text).not.toMatch(/[A-Za-z]/);
    }
    expect(mockI18n.t('search.ranking.topRated', { lng: 'fr' })).toBe('Très bien noté');
    expect(mockI18n.t('search.ranking.topRated', { lng: 'en' })).toBe('Top rated');
    expect(mockI18n.t('search.ranking.topRated', { lng: 'ar' })).toBe('تقييم ممتاز');
  });
});

describe('RankingReasons', () => {
  it('draws nothing without reasons', () => {
    expect(RankingReasons({ reasons: undefined })).toBeNull();
    expect(RankingReasons({ reasons: ['unknown'] })).toBeNull();
  });

  it('draws one neutral badge with an icon and a word per chip, 2 at most', () => {
    const element = RankingReasons({
      reasons: ['near', 'top_rated', 'available_today'],
    }) as ReactElement<{ children: Child[] }> | null;

    const badges = chipsOf(element);
    expect(badges).toHaveLength(2);
    expect(badges.map((badge) => badge.props.label)).toEqual(['Proche', 'Très bien noté']);
    expect(badges.map((badge) => badge.props.icon)).toEqual(['map-pin', 'star']);
    expect(badges.every((badge) => badge.props.variant === 'neutral')).toBe(true);
  });
});
