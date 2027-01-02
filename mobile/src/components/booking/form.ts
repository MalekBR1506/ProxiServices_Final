import type { ProviderCategory, ProviderService } from '@/lib/providers';

// The rules of the booking form, the same as the server's (server/lib/validation/booking.ts and
// docs/api-contract.md, "Create a booking"). Pure functions: tested in __tests__/booking-form.test.ts.
// The draft is sent to POST /api/bookings by submit.ts.

export const ADDRESS_MIN = 5;
export const ADDRESS_MAX = 191;
export const DESCRIPTION_MIN = 10;
export const DESCRIPTION_MAX = 1000;

export type Time = Readonly<{ hours: number; minutes: number }>;

export type BookingDraft = Readonly<{
  // Null or '' when no precise service is chosen: it is optional.
  serviceId: string | null;
  // The day in Tunisia, "2026-12-24".
  day: string | null;
  time: Time | null;
  address: string;
  description: string;
  // "C'est urgent": as soon as possible, no day and no time (the server sets the time).
  urgent?: boolean;
}>;

export type BookingError = 'required' | 'past' | 'tooShort' | 'tooLong' | 'closed';

export type BookingErrors = Partial<
  Record<'day' | 'time' | 'address' | 'description' | 'urgent', BookingError>
>;

// The bookable slots, the same as server/lib/booking/slot.ts: from 07:00 to 20:00, every 30 minutes,
// from today to 28 days ahead, at least 2 hours from now, in Tunisia time (UTC+1 all year) whatever the zone of the phone. When
// the availability calendar lands, slotsFor and isSelectableDay take the free slots of the provider.
export const BOOKING_DAYS_AHEAD = 28;
export const MIN_NOTICE_MS = 2 * 60 * 60 * 1000;
const TUNIS_OFFSET_MS = 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const FIRST_SLOT_MINUTES = 7 * 60;
const LAST_SLOT_MINUTES = 20 * 60;
const SLOT_STEP_MINUTES = 30;

const dayOfMs = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

// The midnight UTC of a day key: only to compute and to format days.
export const dayDate = (day: string): Date => new Date(`${day}T00:00:00.000Z`);

export function todayInTunis(now: Date): string {
  return dayOfMs(now.getTime() + TUNIS_OFFSET_MS);
}

export function addDays(day: string, count: number): string {
  return dayOfMs(dayDate(day).getTime() + count * DAY_MS);
}

// The day and the time in Tunisia, as one moment; null while one of them is missing.
export function scheduledAt(day: string | null, time: Time | null): Date | null {
  if (!day || !time) return null;
  const minutes = time.hours * 60 + time.minutes;
  return new Date(dayDate(day).getTime() + minutes * 60 * 1000 - TUNIS_OFFSET_MS);
}

// The slots of a day that can still be booked: none outside the window, and none too soon.
export function slotsFor(day: string, now: Date): Time[] {
  const today = todayInTunis(now);
  if (day < today || day > addDays(today, BOOKING_DAYS_AHEAD)) return [];
  const slots: Time[] = [];
  for (let at = FIRST_SLOT_MINUTES; at <= LAST_SLOT_MINUTES; at += SLOT_STEP_MINUTES) {
    const time = { hours: Math.floor(at / 60), minutes: at % 60 };
    const moment = scheduledAt(day, time);
    if (moment && moment.getTime() - now.getTime() >= MIN_NOTICE_MS) slots.push(time);
  }
  return slots;
}

// An urgent request is only accepted from 07:00 (included) to 20:00 (excluded) in Tunisia time, the same
// as server/lib/booking/slot.ts (isUrgentOpen), until the provider's own hours exist.
export function isUrgentOpen(now: Date): boolean {
  const local = new Date(now.getTime() + TUNIS_OFFSET_MS);
  const minutes = local.getUTCHours() * 60 + local.getUTCMinutes();
  return minutes >= FIRST_SLOT_MINUTES && minutes < LAST_SLOT_MINUTES;
}

export function isSelectableDay(day: string, now: Date): boolean {
  return slotsFor(day, now).length > 0;
}

// The slots that somebody already booked, from GET /api/providers/{id}/taken-slots. They are shown, but
// can not be chosen.
export function takenPath(providerId: string, day: string): string {
  return `/api/providers/${encodeURIComponent(providerId)}/taken-slots?day=${day}`;
}

export function isTaken(day: string, time: Time, taken: readonly string[]): boolean {
  const moment = scheduledAt(day, time)?.getTime();
  return taken.some((value) => Date.parse(value) === moment);
}

export function sameTime(a: Time | null, b: Time): boolean {
  return a !== null && a.hours === b.hours && a.minutes === b.minutes;
}

// The weeks of the calendar, Monday first: every week that holds a day from today to today + 28.
export function calendarWeeks(now: Date): string[][] {
  const today = todayInTunis(now);
  const last = addDays(today, BOOKING_DAYS_AHEAD);
  const sinceMonday = (dayDate(today).getUTCDay() + 6) % 7;
  const weeks: string[][] = [];
  for (let start = addDays(today, -sinceMonday); start <= last; start = addDays(start, 7)) {
    weeks.push(Array.from({ length: 7 }, (_, index) => addDays(start, index)));
  }
  return weeks;
}

function textError(value: string, min: number, max: number): BookingError | undefined {
  const length = value.trim().length;
  if (length === 0) return 'required';
  if (length < min) return 'tooShort';
  return length > max ? 'tooLong' : undefined;
}

export function validateBooking(draft: BookingDraft, now: Date): BookingErrors {
  const errors: BookingErrors = {};
  if (draft.urgent) {
    // No day and no time: the request is for now, while the day is open.
    if (!isUrgentOpen(now)) errors.urgent = 'closed';
  } else {
    if (!draft.day) errors.day = 'required';
    if (!draft.time) errors.time = 'required';
    const moment = scheduledAt(draft.day, draft.time);
    // A day in the past can not be picked, so a moment too soon is a matter of the hour.
    if (moment && moment.getTime() - now.getTime() < MIN_NOTICE_MS) errors.time = 'past';
  }

  const address = textError(draft.address, ADDRESS_MIN, ADDRESS_MAX);
  if (address) errors.address = address;
  const description = textError(draft.description, DESCRIPTION_MIN, DESCRIPTION_MAX);
  if (description) errors.description = description;
  return errors;
}

// A route parameter arrives as a string, several strings or nothing.
export function firstParam(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? '';
}

// The service asked for in the link, only when it is one of this provider's.
export function initialServiceId(
  asked: string,
  services: readonly Pick<ProviderService, 'id'>[],
): string | null {
  return services.some((service) => service.id === asked) ? asked : null;
}

// The category sent by the chatbot (a trade slug), only when this provider offers it. It is only
// shown: a booking has no category.
export function askedCategory(
  slug: string,
  categories: readonly ProviderCategory[],
): ProviderCategory | null {
  return categories.find((category) => category.slug === slug) ?? null;
}

// The problem sent in the link, as the field can hold it.
export function initialDescription(asked: string): string {
  return asked.trim().slice(0, DESCRIPTION_MAX);
}

// The same shape as the server accepts: a date, a time and a zone ("Z" or an offset).
const ISO_MOMENT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;

// The slot sent in the link (`scheduledAt`), as a day and a time in Tunisia. Null when it is missing,
// unreadable or not a bookable slot: the client then picks one.
export function initialSlot(asked: string, now: Date): { day: string; time: Time } | null {
  if (!ISO_MOMENT.test(asked)) return null;
  const moment = new Date(asked);
  if (Number.isNaN(moment.getTime())) return null;
  const day = todayInTunis(moment);
  const time = slotsFor(day, now).find(
    (slot) => scheduledAt(day, slot)?.getTime() === moment.getTime(),
  );
  return time ? { day, time } : null;
}
