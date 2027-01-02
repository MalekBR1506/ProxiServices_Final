import ar from '@/i18n/ar.json';
import en from '@/i18n/en.json';
import fr from '@/i18n/fr.json';
import {
  BADGE_ICONS,
  badgeSections,
  badgeText,
  BRAND_NAME,
  cardBadges,
  howToEarn,
  CLIENT_BADGE_IDS,
  PROVIDER_BADGE_IDS,
  progressText,
  providerStats,
  readClientBadges,
  readProviderBadges,
  type MyBadges,
  type ProviderProgress,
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

describe('"Mes badges"', () => {
  const format = (value: number) => String(value);
  const provider = (over: Partial<ProviderProgress> = {}, badges: { id: string }[] = []) =>
    ({
      role: 'PROVIDER',
      badges,
      progress: {
        answeredRequests: 3,
        acceptanceRate: null,
        medianAnswerMinutes: null,
        ratingAvg: 4.6,
        ratingCount: 3,
        completedJobs: 12,
        totalRequests: 3,
        ...over,
      },
    }) as MyBadges;

  it('lists the missing provider badges, never "Nouveau sur …" as one to earn', () => {
    const { earned, toEarn } = badgeSections(provider({}, [{ id: 'VERIFIED' }, { id: 'NEW' }]));
    expect(earned.map((badge) => badge.id)).toEqual(['VERIFIED', 'NEW']);
    expect(toEarn.map((badge) => badge.id)).toEqual([
      'TOP_RATED',
      'FAST_REPLY',
      'RELIABLE',
      'JOBS_100',
      'JOBS_50',
    ]);
  });

  it('does not ask for "50 travaux" when "100 travaux" is earned', () => {
    const { toEarn } = badgeSections(provider({}, [{ id: 'JOBS_100' }]));
    expect(toEarn.map((badge) => badge.id)).not.toContain('JOBS_50');
  });

  it('never lists "Membre depuis" as a client badge to earn', () => {
    const data = {
      role: 'CLIENT',
      badges: [{ id: 'MEMBER_SINCE', year: 2026 }],
      progress: { reviewsWritten: 4, completedBookings: 2, mostWithOneProvider: 2 },
    } as MyBadges;
    expect(badgeSections(data).toEarn.map((badge) => badge.id)).toEqual([
      'RELIABLE_CLIENT',
      'HELPFUL_REVIEWS',
      'LOYAL',
    ]);
    expect(progressText('HELPFUL_REVIEWS', data, format)).toEqual({
      key: 'badges.progress.count',
      params: { done: '4', goal: '10' },
    });
    expect(progressText('LOYAL', data, format)?.params).toEqual({ done: '2', goal: '5' });
    expect(progressText('RELIABLE_CLIENT', data, format)).toBeNull();
  });

  it('shows the finished jobs and the rating of a provider', () => {
    expect(progressText('JOBS_50', provider(), format)?.params).toEqual({ done: '12', goal: '50' });
    expect(progressText('TOP_RATED', provider(), format)).toEqual({
      key: 'badges.progress.rating',
      params: { rating: '4.6', reviews: '3', goal: '10' },
    });
    expect(progressText('FAST_REPLY', provider(), format)).toBeNull();
  });

  it('shows no percentage below 5 answered requests, never "0 %"', () => {
    const lines = providerStats(provider().progress as ProviderProgress, format);
    expect(lines).toEqual([{ key: 'badges.stats.notYet', params: { done: '3', goal: '5' } }]);
    expect(JSON.stringify(lines)).not.toContain('rate');
  });

  it('shows the rate and the median from 5 answered requests', () => {
    const progress = provider({ answeredRequests: 6, acceptanceRate: 0, medianAnswerMinutes: 41 })
      .progress as ProviderProgress;
    expect(providerStats(progress, format)).toEqual([
      { key: 'badges.stats.rate', params: { rate: '0' } },
      { key: 'badges.stats.median', params: { minutes: '41' } },
    ]);
  });

  it('every badge has a "how to earn" text in the three languages', () => {
    for (const id of [...PROVIDER_BADGE_IDS, ...CLIENT_BADGE_IDS]) {
      expect(howToEarn(id).key).toBe(`badges.howTo.${id}`);
      for (const dictionary of [fr, ar, en]) {
        expect(dictionary.badges.howTo[id]).toEqual(expect.any(String));
      }
    }
  });
});
