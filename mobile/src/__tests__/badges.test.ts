import ar from '@/i18n/ar.json';
import en from '@/i18n/en.json';
import fr from '@/i18n/fr.json';
import {
  BADGE_ICONS,
  badgeText,
  BRAND_NAME,
  cardBadges,
  CLIENT_BADGE_IDS,
  PROVIDER_BADGE_IDS,
  readClientBadges,
  readProviderBadges,
} from '@/lib/badges';

// The badges the server computes (lib/badges.ts): reading them from an answer, their text and icon,
// and which ones a card shows.

describe('readProviderBadges', () => {
  it('keeps the badges the app knows, in the order of the server', () => {
    expect(readProviderBadges([{ id: 'TOP_RATED' }, { id: 'FAST_REPLY' }])).toEqual([
      { id: 'TOP_RATED' },
      { id: 'FAST_REPLY' },
    ]);
  });

  it('leaves out a badge added later on the server and anything that is not a badge', () => {
    expect(readProviderBadges([{ id: 'SOMETHING_NEW' }, null, 'NEW', { id: 'NEW' }])).toEqual([
      { id: 'NEW' },
    ]);
  });

  it('gives [] when there is no list (an older server)', () => {
    expect(readProviderBadges(undefined)).toEqual([]);
    expect(readProviderBadges({ id: 'NEW' })).toEqual([]);
  });

  it('does not take a client badge as a provider badge', () => {
    expect(readProviderBadges([{ id: 'LOYAL' }])).toEqual([]);
  });
});

describe('readClientBadges', () => {
  it('keeps the year of "Membre depuis"', () => {
    expect(readClientBadges([{ id: 'LOYAL' }, { id: 'MEMBER_SINCE', year: 2026 }])).toEqual([
      { id: 'LOYAL' },
      { id: 'MEMBER_SINCE', year: 2026 },
    ]);
  });
});

describe('badgeText', () => {
  it('passes the brand name as one parameter', () => {
    expect(badgeText({ id: 'NEW' })).toEqual({
      key: 'badges.names.NEW',
      params: { brand: BRAND_NAME },
    });
    expect(fr.badges.names.NEW.replace('{{brand}}', BRAND_NAME)).toBe('Nouveau sur Depanini');
  });

  it('every provider badge has a text in the three languages and an icon', () => {
    for (const id of PROVIDER_BADGE_IDS) {
      for (const dictionary of [fr, ar, en]) {
        expect(dictionary.badges.names[id]).toEqual(expect.any(String));
      }
      expect(BADGE_ICONS[id]).toEqual(expect.any(String));
    }
  });
});

describe('client badges', () => {
  it('every client badge has a text in the three languages and an icon', () => {
    for (const id of CLIENT_BADGE_IDS) {
      for (const dictionary of [fr, ar, en]) {
        expect(dictionary.badges.names[id]).toEqual(expect.any(String));
      }
      expect(BADGE_ICONS[id]).toEqual(expect.any(String));
    }
  });

  it('passes the year of sign-up to "Membre depuis"', () => {
    expect(badgeText({ id: 'MEMBER_SINCE', year: 2026 })).toEqual({
      key: 'badges.names.MEMBER_SINCE',
      params: { year: 2026 },
    });
  });
});

describe('cardBadges', () => {
  const badges = [
    { id: 'VERIFIED' },
    { id: 'TOP_RATED' },
    { id: 'FAST_REPLY' },
    { id: 'NEW' },
  ] as const;

  it('keeps at most `max`, without the hidden ones', () => {
    expect(cardBadges(badges, 2, ['VERIFIED'])).toEqual([
      { id: 'TOP_RATED' },
      { id: 'FAST_REPLY' },
    ]);
  });

  it('gives [] when nothing is left', () => {
    expect(cardBadges([{ id: 'VERIFIED' }], 2, ['VERIFIED'])).toEqual([]);
  });
});
