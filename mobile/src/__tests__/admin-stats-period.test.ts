import { configureApi } from '@/lib/api';
import {
  fetchAdminStats,
  formatPercent,
  isPeriodStats,
  periodTiles,
  pickParam,
  pointLabel,
  pointName,
  rankedRows,
  seriesPoints,
  statsPath,
  tradeName,
  type PeriodStats,
} from '@/lib/admin-stats';

const ZERO = {
  PENDING: 0,
  ACCEPTED: 0,
  DECLINED: 0,
  IN_PROGRESS: 0,
  COMPLETED: 0,
  CANCELLED: 0,
};

function periodStats(over: Partial<PeriodStats> = {}): PeriodStats {
  return {
    period: '7d',
    unit: 'day',
    from: '2026-12-03',
    to: '2026-12-09',
    newClients: 4,
    newProviders: 1,
    pendingProviders: 2,
    bookings: {
      total: 6,
      byStatus: { ...ZERO, COMPLETED: 3, CANCELLED: 1, PENDING: 2 },
      completionRate: 50,
      cancellationRate: 16.7,
      series: [
        { start: '2026-12-03', total: 2, byStatus: ZERO },
        { start: '2026-12-04', total: 4, byStatus: ZERO },
      ],
    },
    topTrades: [
      {
        slug: 'plumbing',
        nameFr: 'Plomberie',
        nameAr: 'سباكة',
        nameEn: 'Plumbing',
        icon: 'droplet',
        bookings: 4,
      },
      {
        slug: 'painting',
        nameFr: 'Peinture',
        nameAr: '',
        nameEn: 'Painting',
        icon: 'brush',
        bookings: 1,
      },
    ],
    topAreas: [{ area: 'Ben Arous', governorate: 'BEN_AROUS', bookings: 3 }],
    reports: { open: 1, resolved: 2, avgResolutionDays: 0.5 },
    ...over,
  };
}

const ALL_TIME = {
  users: { total: 3, clients: 1, providers: 1, admins: 1 },
  providers: { pending: 2, approved: 0, suspended: 0 },
  reviews: { count: 0, average: null },
  bookings: { thisWeek: 0, byStatus: ZERO },
  reports: { open: 1, avgResolutionDays: null },
  bookingsPerWeek: [],
};

describe('statsPath and fetchAdminStats', () => {
  const fetchMock = jest.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    process.env.EXPO_PUBLIC_API_URL = 'http://192.168.1.20:3000';
    configureApi({ getToken: () => 'admin-token', onUnauthorized: jest.fn() });
  });

  afterAll(() => {
    delete process.env.EXPO_PUBLIC_API_URL;
    configureApi(null);
  });

  const answer = (stats: unknown) =>
    fetchMock.mockResolvedValue({
      status: 200,
      ok: true,
      text: async () => JSON.stringify({ stats }),
    });

  it('asks for the period in the query, and nothing without one', () => {
    expect(statsPath('30d')).toBe('/api/admin/stats?period=30d');
    expect(statsPath()).toBe('/api/admin/stats');
  });

  it('gives the stats with the numbers of the period asked for', async () => {
    answer({ ...ALL_TIME, period: periodStats({ period: '30d', unit: 'week' }) });

    const stats = await fetchAdminStats(undefined, '30d');
    expect(fetchMock.mock.calls[0][0]).toBe('http://192.168.1.20:3000/api/admin/stats?period=30d');
    expect(stats.period?.period).toBe('30d');
  });

  it('refuses an answer without the period, or with another period', async () => {
    answer(ALL_TIME);
    await expect(fetchAdminStats(undefined, '7d')).rejects.toThrow('no period');

    answer({ ...ALL_TIME, period: periodStats({ period: '12m', unit: 'month' }) });
    await expect(fetchAdminStats(undefined, '7d')).rejects.toThrow('no period');
  });

  it('still accepts the old answer when no period is asked for', async () => {
    answer(ALL_TIME);
    await expect(fetchAdminStats()).resolves.toMatchObject({ users: { total: 3 } });
  });
});

describe('isPeriodStats', () => {
  it('accepts an area whose governorate is not known', () => {
    expect(
      isPeriodStats(periodStats({ topAreas: [{ area: 'Sfax', governorate: null, bookings: 2 }] })),
    ).toBe(true);
  });

  it('accepts a full period, with null rates and a null average', () => {
    expect(isPeriodStats(periodStats())).toBe(true);
    expect(
      isPeriodStats(
        periodStats({
          bookings: { ...periodStats().bookings, completionRate: null, cancellationRate: null },
          reports: { open: 0, resolved: 0, avgResolutionDays: null },
        }),
      ),
    ).toBe(true);
  });

  it.each([
    ['an unknown period', { period: '1y' }],
    ['an unknown unit', { unit: 'year' }],
    ['a bad date', { from: '3 Dec' }],
    ['a negative count', { newClients: -1 }],
    ['a ranking that is not a list', { topTrades: null }],
    ['the old ranking by delegation', { topAreas: undefined, topDelegations: [] }],
    ['an area without a name', { topAreas: [{ area: null, governorate: 'TUNIS', bookings: 1 }] }],
  ])('refuses %s', (_label, over) => {
    expect(isPeriodStats({ ...periodStats(), ...over })).toBe(false);
  });

  it('refuses nothing at all', () => {
    expect(isPeriodStats(null)).toBe(false);
    expect(isPeriodStats('7d')).toBe(false);
  });
});

describe('periodTiles', () => {
  it('gives the nine tiles in order, with their kind', () => {
    expect(periodTiles(periodStats()).map((tile) => [tile.key, tile.value, tile.kind])).toEqual([
      ['newClients', 4, 'count'],
      ['newProviders', 1, 'count'],
      ['pendingProviders', 2, 'count'],
      ['bookings', 6, 'count'],
      ['completionRate', 50, 'percent'],
      ['cancellationRate', 16.7, 'percent'],
      ['openReports', 1, 'count'],
      ['resolvedReports', 2, 'count'],
      ['avgResolutionDays', 0.5, 'days'],
    ]);
  });

  it('opens the providers to validate and the reports, and nothing for the others', () => {
    const targets = Object.fromEntries(
      periodTiles(periodStats()).map((tile) => [tile.key, tile.target]),
    );

    expect(targets.pendingProviders).toEqual({
      pathname: '/providers',
      params: { status: 'PENDING' },
    });
    expect(targets.newProviders).toEqual(targets.pendingProviders);
    expect(targets.openReports).toEqual({ pathname: '/reports', params: { filter: 'open' } });
    expect(targets.resolvedReports).toEqual({
      pathname: '/reports',
      params: { filter: 'resolved' },
    });
    expect(targets.newClients).toBeUndefined();
    expect(targets.bookings).toBeUndefined();
    expect(targets.completionRate).toBeUndefined();
  });

  it('uses the "to handle" tile only when there is something to handle', () => {
    const alerts = (stats: PeriodStats) =>
      periodTiles(stats)
        .filter((tile) => tile.alert)
        .map((tile) => tile.key);

    expect(alerts(periodStats())).toEqual(['pendingProviders', 'openReports']);
    expect(
      alerts(
        periodStats({
          pendingProviders: 0,
          reports: { open: 0, resolved: 0, avgResolutionDays: 1 },
        }),
      ),
    ).toEqual([]);
  });

  it('keeps a missing rate as null (the screen shows a dash)', () => {
    const empty = periodStats({
      bookings: {
        ...periodStats().bookings,
        total: 0,
        completionRate: null,
        cancellationRate: null,
      },
    });
    const rates = periodTiles(empty).filter((tile) => tile.kind === 'percent');

    expect(rates.map((tile) => tile.value)).toEqual([null, null]);
  });
});

describe('the formats of the overview', () => {
  it('writes a percentage of the server (already in %) for each language', () => {
    expect(formatPercent(50, 'en')).toBe('50%');
    expect(formatPercent(16.7, 'en')).toBe('16.7%');
    expect(formatPercent(16.7, 'fr').replace(/\s/g, ' ')).toBe('16,7 %');
    expect(formatPercent(0, 'ar')).not.toBe('');
  });

  it('writes the label of a bar without moving the day with the time zone of the phone', () => {
    expect(pointLabel('2026-12-03', 'day', 'en')).toBe('Dec 3');
    expect(pointLabel('2026-12-07', 'week', 'en')).toBe('Dec 7');
    expect(pointLabel('2026-12-01', 'month', 'en')).toBe('Dec');
    expect(pointName('2026-12-01', 'month', 'en')).toBe('December 2026');
    expect(pointName('2026-01-01', 'day', 'en')).toBe('January 1');
    expect(pointLabel('2026-12-03', 'day', 'fr')).toMatch(/^3 déc/);
  });

  it('turns the series into the points of the bar chart', () => {
    expect(seriesPoints(periodStats())).toEqual([
      { weekStart: '2026-12-03', count: 2 },
      { weekStart: '2026-12-04', count: 4 },
    ]);
  });

  it('gives each row of a ranking its share of the largest value', () => {
    const rows = rankedRows(
      periodStats().topTrades,
      (trade) => trade.slug,
      (trade) => trade.nameFr,
      (trade) => trade.bookings,
    );

    expect(rows).toEqual([
      { key: 'plumbing', label: 'Plomberie', value: 4, share: 1 },
      { key: 'painting', label: 'Peinture', value: 1, share: 0.25 },
    ]);
    expect(rankedRows([], String, String, () => 0)).toEqual([]);
    expect(
      rankedRows(
        [{ n: 0 }],
        () => 'a',
        () => 'a',
        (item) => item.n,
      )[0].share,
    ).toBe(0);
  });

  it('names a trade in the language of the app, in French when the name is missing', () => {
    const [plumbing, painting] = periodStats().topTrades;

    expect(tradeName(plumbing, 'ar')).toBe('سباكة');
    expect(tradeName(plumbing, 'en')).toBe('Plumbing');
    expect(tradeName(plumbing, 'fr')).toBe('Plomberie');
    expect(tradeName(painting, 'ar')).toBe('Peinture');
  });
});

describe('pickParam', () => {
  const STATUSES = ['PENDING', 'APPROVED', 'SUSPENDED'] as const;

  it('keeps a value that is allowed, the first one of a list', () => {
    expect(pickParam('PENDING', STATUSES)).toBe('PENDING');
    expect(pickParam(['APPROVED', 'PENDING'], STATUSES)).toBe('APPROVED');
  });

  it('gives null for a missing or unknown value', () => {
    expect(pickParam(undefined, STATUSES)).toBeNull();
    expect(pickParam('pending', STATUSES)).toBeNull();
    expect(pickParam('', STATUSES)).toBeNull();
    expect(pickParam([], STATUSES)).toBeNull();
  });
});
