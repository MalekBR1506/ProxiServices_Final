import { fetchAdminStats, isAdminStats, overviewTiles, type AdminStats } from '@/lib/admin-stats';
import { configureApi } from '@/lib/api';

// The admin overview numbers (GET /api/admin/stats): the guard, the request and the tiles.

const API = 'http://192.168.1.20:3000';
const fetchMock = jest.fn();

const STATS: AdminStats = {
  users: { total: 25, clients: 3, providers: 21, admins: 1 },
  providers: { pending: 2, approved: 18, suspended: 1 },
  reviews: { count: 12, average: 4.5 },
  bookings: { thisWeek: 4, byStatus: { PENDING: 1 } },
  reports: { open: 0, avgResolutionDays: null },
  bookingsPerWeek: [
    { weekStart: '2026-11-02', count: 0 },
    { weekStart: '2026-11-09', count: 3 },
  ],
};

function answer(status: number, body?: unknown) {
  fetchMock.mockResolvedValue({
    status,
    ok: status >= 200 && status < 300,
    text: async () => (body === undefined ? '' : JSON.stringify(body)),
  });
}

beforeEach(() => {
  fetchMock.mockReset();
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  process.env.EXPO_PUBLIC_API_URL = API;
  configureApi({ getToken: () => 'token', onUnauthorized: jest.fn() });
});

afterAll(() => {
  delete process.env.EXPO_PUBLIC_API_URL;
  configureApi(null);
});

describe('isAdminStats', () => {
  it('accepts the answer of the server', () => {
    expect(isAdminStats(STATS)).toBe(true);
  });

  it('refuses an answer without a field the screen reads, or with a bad week', () => {
    expect(isAdminStats({ ...STATS, users: {} })).toBe(false);
    expect(isAdminStats({ ...STATS, reports: { open: -1 } })).toBe(false);
    expect(isAdminStats({ ...STATS, bookingsPerWeek: [{ weekStart: 'monday', count: 1 }] })).toBe(
      false,
    );
    expect(isAdminStats(null)).toBe(false);
  });
});

describe('fetchAdminStats', () => {
  it('asks GET /api/admin/stats with the token and gives the stats', async () => {
    answer(200, { stats: STATS });
    await expect(fetchAdminStats()).resolves.toEqual(STATS);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${API}/api/admin/stats`);
    expect(init.headers.Authorization).toBe('Bearer token');
  });

  it('refuses an answer that is not the stats', async () => {
    answer(200, { stats: { users: 3 } });
    await expect(fetchAdminStats()).rejects.toThrow();
  });

  it('throws the ApiError of a refused call', async () => {
    answer(403, { error: { code: 'FORBIDDEN', message: 'Forbidden' } });
    await expect(fetchAdminStats()).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });
});

describe('overviewTiles', () => {
  it('gives the four tiles in order, the things to handle in alert only when there are some', () => {
    expect(overviewTiles(STATS)).toEqual([
      { key: 'users', value: 25, alert: false },
      { key: 'pendingProviders', value: 2, alert: true },
      { key: 'bookingsThisWeek', value: 4, alert: false },
      { key: 'openReports', value: 0, alert: false },
    ]);
  });
});
