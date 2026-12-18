import {
  buildTimeOffBody,
  calendarStrings,
  createTimeOff,
  deleteErrorMessage,
  deleteTimeOff,
  describeTimeOffFailure,
  EMPTY_TIME_OFF,
  fetchAvailability,
  fetchTimeOffs,
  isInterval,
  isTimeOff,
  loadErrorMessage,
  saveAvailability,
  saveErrorMessage,
  validateTimeOff,
} from '@/components/provider/calendar';
import { ApiError, configureApi } from '@/lib/api';
import { rowsFromAvailability } from '@/lib/schedule';

// The requests, the guards, the form of a day off and the error texts of the Calendrier tab.

const API = 'http://192.168.1.20:3000';
const fetchMock = jest.fn();

function answer(status: number, body?: unknown) {
  fetchMock.mockResolvedValue({
    status,
    ok: status >= 200 && status < 300,
    text: async () => (body === undefined ? '' : JSON.stringify(body)),
  });
}

const apiError = (code: string, fields?: Record<string, string>) =>
  new ApiError({ status: 400, code, message: 'English message', fields });

const MONDAY = { weekday: 1, startMinute: 540, endMinute: 1020 };
const OFF = {
  id: 't1',
  from: '2026-12-20T23:00:00.000Z',
  to: '2026-12-21T23:00:00.000Z',
  reason: null,
};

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

describe('requests', () => {
  it('reads the weekly hours', async () => {
    answer(200, { availability: [MONDAY] });
    await expect(fetchAvailability()).resolves.toEqual([MONDAY]);
    expect(fetchMock.mock.calls[0][0]).toBe(`${API}/api/provider/availability`);
  });

  it('refuses an answer that is not a list of intervals', async () => {
    answer(200, { availability: [{ weekday: 'lundi' }] });
    await expect(fetchAvailability()).rejects.toBeDefined();
    answer(200, {});
    await expect(fetchAvailability()).rejects.toBeDefined();
  });

  it('saves the whole week with PUT', async () => {
    answer(200, { availability: [MONDAY] });
    const week = await saveAvailability(rowsFromAvailability([MONDAY]));
    expect(week).toEqual([MONDAY]);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${API}/api/provider/availability`);
    expect(init.method).toBe('PUT');
    expect(JSON.parse(init.body)).toEqual({ availability: [MONDAY] });
  });

  it('lists, adds and deletes days off', async () => {
    answer(200, { timeOffs: [OFF] });
    await expect(fetchTimeOffs()).resolves.toEqual([OFF]);

    answer(201, { timeOff: OFF });
    await expect(createTimeOff({ from: OFF.from, to: OFF.to })).resolves.toEqual(OFF);
    expect(fetchMock.mock.calls[1][1].method).toBe('POST');

    answer(204);
    await deleteTimeOff('t 1');
    expect(fetchMock.mock.calls[2][0]).toBe(`${API}/api/provider/time-off/t%201`);
    expect(fetchMock.mock.calls[2][1].method).toBe('DELETE');
  });
});

describe('guards', () => {
  it('accept the shapes of the API and refuse the others', () => {
    expect(isInterval(MONDAY)).toBe(true);
    expect(isInterval({ weekday: 1.5, startMinute: 0, endMinute: 1 })).toBe(false);
    expect(isInterval(null)).toBe(false);
    expect(isTimeOff(OFF)).toBe(true);
    expect(isTimeOff({ ...OFF, reason: 'Vacances' })).toBe(true);
    expect(isTimeOff({ ...OFF, reason: 3 })).toBe(false);
    expect(isTimeOff({ id: 't1' })).toBe(false);
  });
});

describe('form of a day off', () => {
  it('asks for both days', () => {
    expect(validateTimeOff(EMPTY_TIME_OFF)).toEqual({
      firstDay: calendarStrings.offFirstRequired,
      lastDay: calendarStrings.offLastRequired,
    });
  });

  it('refuses a last day before the first and a reason that is too long', () => {
    expect(
      validateTimeOff({ firstDay: '2026-12-22', lastDay: '2026-12-21', reason: '' }).lastDay,
    ).toBe(calendarStrings.offLastBeforeFirst);
    expect(
      validateTimeOff({ firstDay: '2026-12-21', lastDay: '2026-12-21', reason: 'x'.repeat(201) })
        .reason,
    ).toBe(calendarStrings.offReasonTooLong);
  });

  it('accepts one day and builds whole days without an empty reason', () => {
    const values = { firstDay: '2026-12-21', lastDay: '2026-12-21', reason: '  ' };
    expect(validateTimeOff(values)).toEqual({});
    expect(buildTimeOffBody(values)).toEqual({
      from: '2026-12-20T23:00:00.000Z',
      to: '2026-12-21T23:00:00.000Z',
    });
    expect(buildTimeOffBody({ ...values, reason: ' Vacances ' }).reason).toBe('Vacances');
  });
});

describe('error texts', () => {
  it('say the right thing for each code', () => {
    expect(loadErrorMessage(apiError('NOT_FOUND'))).toBe(calendarStrings.profileNotFound);
    expect(loadErrorMessage(apiError('FORBIDDEN'))).toBe(calendarStrings.forbidden);
    expect(saveErrorMessage(apiError('VALIDATION_ERROR'))).toBe(calendarStrings.invalidWeek);
    expect(deleteErrorMessage(apiError('NOT_FOUND'))).toBe(calendarStrings.offNotFound);
    expect(loadErrorMessage(new Error('boom'))).not.toBe('');
  });

  it('maps the fields of a 400 on a day off to French', () => {
    expect(describeTimeOffFailure(apiError('VALIDATION_ERROR', { to: 'x' }))).toEqual({
      fields: { lastDay: calendarStrings.offLastBeforeFirst },
      form: null,
    });
    const other = describeTimeOffFailure(new Error('boom'));
    expect(other.fields).toEqual({});
    expect(other.form).not.toBeNull();
  });
});
