import { appT, liveTexts, type Translate } from '@/i18n/live';
import { api, ApiError } from '@/lib/api';
import { errorMessage } from '@/lib/error-messages';
import {
  availabilityBody,
  wholeDaysRange,
  type DayRow,
  type Interval,
  type TimeOff,
} from '@/lib/schedule';

// The Calendrier tab of a provider: the weekly hours (/api/provider/availability) and the days off
// (/api/provider/time-off), docs/api-contract.md "Provider availability" and "Provider time off". The
// requests, the form of a day off, the texts and the errors, without React, tested in
// __tests__/provider-calendar.test.ts. The pure date logic is in lib/schedule.ts.

export const REASON_MAX = 200;
// How many days ahead a day off can start.
export const DAYS_AHEAD = 180;

// The texts of the Calendrier tab, in the dictionaries (provider.calendar in fr/ar/en.json). A component
// reads them with the `t` of useTranslation() (textsWith(t, calendarKeys)); the code here and the tests
// read calendarStrings, which looks up the current language each time.
export const calendarKeys = {
  title: 'provider.calendar.title',
  hoursTitle: 'provider.calendar.hoursTitle',
  hoursHint: 'provider.calendar.hoursHint',
  loading: 'provider.calendar.loading',
  errorTitle: 'provider.calendar.errorTitle',
  open: 'provider.calendar.open',
  closed: 'provider.calendar.closed',
  from: 'provider.calendar.from',
  to: 'provider.calendar.to',
  close: 'provider.calendar.close',
  save: 'provider.calendar.save',
  saved: 'provider.calendar.saved',
  unsaved: 'provider.calendar.unsaved',
  endAfterStart: 'provider.calendar.endAfterStart',
  fixBeforeSaving: 'provider.calendar.fixBeforeSaving',
  invalidWeek: 'provider.calendar.invalidWeek',
  forbidden: 'provider.calendar.forbidden',
  profileNotFound: 'provider.calendar.profileNotFound',
  noHoursNotice: 'provider.calendar.noHoursNotice',
  offTitle: 'provider.calendar.offTitle',
  offAdd: 'provider.calendar.offAdd',
  offEmptyTitle: 'provider.calendar.offEmptyTitle',
  offEmptyMessage: 'provider.calendar.offEmptyMessage',
  offAddTitle: 'provider.calendar.offAddTitle',
  offFirstDay: 'provider.calendar.offFirstDay',
  offLastDay: 'provider.calendar.offLastDay',
  offDayPlaceholder: 'provider.calendar.offDayPlaceholder',
  offFirstSheet: 'provider.calendar.offFirstSheet',
  offLastSheet: 'provider.calendar.offLastSheet',
  offReason: 'provider.calendar.offReason',
  offReasonPlaceholder: 'provider.calendar.offReasonPlaceholder',
  offSave: 'provider.calendar.offSave',
  offCancel: 'provider.calendar.offCancel',
  offAdded: 'provider.calendar.offAdded',
  offDeleted: 'provider.calendar.offDeleted',
  offDelete: 'provider.calendar.offDelete',
  offConfirmTitle: 'provider.calendar.offConfirmTitle',
  offConfirmDelete: 'provider.calendar.offConfirmDelete',
  offConfirmCancel: 'provider.calendar.offConfirmCancel',
  offFirstRequired: 'provider.calendar.offFirstRequired',
  offLastRequired: 'provider.calendar.offLastRequired',
  offLastBeforeFirst: 'provider.calendar.offLastBeforeFirst',
  offReasonTooLong: ['provider.calendar.offReasonTooLong', { max: REASON_MAX }],
  offNotFound: 'provider.calendar.offNotFound',
  offFailed: 'provider.calendar.offFailed',
  hoursFailed: 'provider.calendar.hoursFailed',
} as const;

export const calendarStrings = Object.assign(liveTexts(calendarKeys), {
  startSheet: (day: string, t: Translate = appT) => t('provider.calendar.startSheet', { day }),
  endSheet: (day: string, t: Translate = appT) => t('provider.calendar.endSheet', { day }),
  offConfirmMessage: (label: string, t: Translate = appT) =>
    t('provider.calendar.offConfirmMessage', { label }),
});

// ---------- the answers of the API ----------

function invalidResponse(): ApiError {
  return new ApiError({
    status: 200,
    code: 'INVALID_RESPONSE',
    message: 'Unexpected answer of the server',
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function isInterval(value: unknown): value is Interval {
  return (
    isRecord(value) &&
    Number.isInteger(value.weekday) &&
    Number.isInteger(value.startMinute) &&
    Number.isInteger(value.endMinute)
  );
}

export function isTimeOff(value: unknown): value is TimeOff {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.from === 'string' &&
    typeof value.to === 'string' &&
    (value.reason === null || typeof value.reason === 'string')
  );
}

function intervals(answer: { availability?: unknown } | undefined): Interval[] {
  if (!Array.isArray(answer?.availability) || !answer.availability.every(isInterval)) {
    throw invalidResponse();
  }
  return answer.availability;
}

export async function fetchAvailability(signal?: AbortSignal): Promise<Interval[]> {
  return intervals(
    await api.get<{ availability?: unknown }>('/api/provider/availability', { signal }),
  );
}

// PUT replaces the whole week and answers the new one.
export async function saveAvailability(rows: readonly DayRow[]): Promise<Interval[]> {
  return intervals(
    await api.put<{ availability?: unknown }>('/api/provider/availability', availabilityBody(rows)),
  );
}

export async function fetchTimeOffs(signal?: AbortSignal): Promise<TimeOff[]> {
  const answer = await api.get<{ timeOffs?: unknown }>('/api/provider/time-off', { signal });
  if (!Array.isArray(answer?.timeOffs) || !answer.timeOffs.every(isTimeOff)) {
    throw invalidResponse();
  }
  return answer.timeOffs;
}

export type TimeOffBody = Readonly<{ from: string; to: string; reason?: string }>;

export async function createTimeOff(body: TimeOffBody): Promise<TimeOff> {
  const answer = await api.post<{ timeOff?: unknown }>('/api/provider/time-off', body);
  if (!isTimeOff(answer?.timeOff)) throw invalidResponse();
  return answer.timeOff;
}

export async function deleteTimeOff(id: string): Promise<void> {
  await api(`/api/provider/time-off/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

// ---------- the form of a day off ----------

export type TimeOffValues = Readonly<{
  // YYYY-MM-DD, the days in Tunis.
  firstDay: string | null;
  lastDay: string | null;
  reason: string;
}>;
export type TimeOffField = keyof TimeOffValues;
export type TimeOffErrors = Partial<Record<TimeOffField, string>>;

export const EMPTY_TIME_OFF: TimeOffValues = { firstDay: null, lastDay: null, reason: '' };

export function validateTimeOff(values: TimeOffValues): TimeOffErrors {
  const errors: TimeOffErrors = {};
  if (values.firstDay === null) errors.firstDay = calendarStrings.offFirstRequired;
  if (values.lastDay === null) errors.lastDay = calendarStrings.offLastRequired;
  if (values.firstDay !== null && values.lastDay !== null && values.lastDay < values.firstDay) {
    errors.lastDay = calendarStrings.offLastBeforeFirst;
  }
  if (values.reason.trim().length > REASON_MAX) errors.reason = calendarStrings.offReasonTooLong;
  return errors;
}

// The body of the POST: whole days from midnight in Tunis (see wholeDaysRange). Call it only when
// validateTimeOff found nothing.
export function buildTimeOffBody(values: TimeOffValues): TimeOffBody {
  const range = wholeDaysRange(values.firstDay ?? '', values.lastDay ?? '');
  const reason = values.reason.trim();
  return reason === '' ? range : { ...range, reason };
}

// ---------- the errors ----------

// A failed load.
export function loadErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return errorMessage(undefined);
  if (error.code === 'NOT_FOUND') return calendarStrings.profileNotFound;
  if (error.code === 'FORBIDDEN') return calendarStrings.forbidden;
  return errorMessage(error.code);
}

// A failed save of the week.
export function saveErrorMessage(error: unknown): string {
  if (error instanceof ApiError && error.code === 'VALIDATION_ERROR') {
    return calendarStrings.invalidWeek;
  }
  return loadErrorMessage(error);
}

// A failed POST of a day off: the form message, and the fields of a 400 in our French.
export function describeTimeOffFailure(error: unknown): {
  fields: TimeOffErrors;
  form: string | null;
} {
  if (!(error instanceof ApiError) || error.code !== 'VALIDATION_ERROR') {
    return { fields: {}, form: loadErrorMessage(error) };
  }
  const received = error.fields ?? {};
  const fields: TimeOffErrors = {};
  if (received.from !== undefined) fields.firstDay = calendarStrings.offFirstRequired;
  if (received.to !== undefined) fields.lastDay = calendarStrings.offLastBeforeFirst;
  if (received.reason !== undefined) fields.reason = calendarStrings.offReasonTooLong;
  if (Object.keys(fields).length === 0) return { fields, form: errorMessage(error.code) };
  return { fields, form: null };
}

// A failed delete.
export function deleteErrorMessage(error: unknown): string {
  if (error instanceof ApiError && error.code === 'NOT_FOUND') return calendarStrings.offNotFound;
  return loadErrorMessage(error);
}
