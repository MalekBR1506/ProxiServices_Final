import {
  agendaErrorMessage,
  fetchAgenda,
  isAgendaBooking,
  statusLabels,
} from '@/components/provider/agenda';
import { ApiError, configureApi } from '@/lib/api';

// The request of the month agenda and what it accepts.

const API = 'http://192.168.1.20:3000';
const fetchMock = jest.fn();

const BOOKING = {
  id: 'b1',
  scheduledAt: '2026-12-21T08:00:00.000Z',
  status: 'PENDING',
  clientName: 'Leila',
  clientPhone: null,
  serviceTitle: null,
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

describe('fetchAgenda', () => {
  it('asks for the month and returns the days', async () => {
    const days = [{ date: '2026-12-21', count: 1, bookings: [BOOKING] }];
    answer(200, { month: '2026-12', timeZone: 'Africa/Tunis', days });
    await expect(fetchAgenda('2026-12')).resolves.toEqual({
      month: '2026-12',
      timeZone: 'Africa/Tunis',
      days,
    });
    expect(fetchMock.mock.calls[0][0]).toBe(`${API}/api/provider/agenda?month=2026-12`);
  });

  it('refuses an answer that is not an agenda', async () => {
    answer(200, { days: [{ date: '2026-12-21', count: 1, bookings: [{ id: 'x' }] }] });
    await expect(fetchAgenda('2026-12')).rejects.toBeInstanceOf(ApiError);
    answer(200, {});
    await expect(fetchAgenda('2026-12')).rejects.toBeInstanceOf(ApiError);
  });

  it('turns an API error into a French message', async () => {
    answer(403, { error: { code: 'FORBIDDEN', message: 'Forbidden' } });
    const error = await fetchAgenda('2026-12').catch((caught: unknown) => caught);
    expect(agendaErrorMessage(error)).not.toBe('');
  });
});

describe('guards and labels', () => {
  it('accepts the six statuses and a null service, and refuses another status', () => {
    for (const status of Object.keys(statusLabels)) {
      expect(isAgendaBooking({ ...BOOKING, status })).toBe(true);
    }
    expect(isAgendaBooking({ ...BOOKING, status: 'DONE' })).toBe(false);
    expect(isAgendaBooking({ ...BOOKING, serviceTitle: 4 })).toBe(false);
  });

  it('takes a client phone that is a text or null, and refuses the other types or a missing field', () => {
    expect(isAgendaBooking({ ...BOOKING, clientPhone: '+21620111222' })).toBe(true);
    expect(isAgendaBooking({ ...BOOKING, clientPhone: null })).toBe(true);
    expect(isAgendaBooking({ ...BOOKING, clientPhone: 20111222 })).toBe(false);
    const withoutPhone: Record<string, unknown> = { ...BOOKING };
    delete withoutPhone.clientPhone;
    expect(isAgendaBooking(withoutPhone)).toBe(false);
  });

  it('has a French label for every status', () => {
    expect(statusLabels).toEqual({
      PENDING: 'En attente',
      ACCEPTED: 'Acceptée',
      DECLINED: 'Refusée',
      IN_PROGRESS: 'En cours',
      COMPLETED: 'Terminée',
      CANCELLED: 'Annulée',
    });
  });
});
