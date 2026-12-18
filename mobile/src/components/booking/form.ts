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
  // The day, as picked (only the day is read).
  day: Date | null;
  time: Time | null;
  address: string;
  description: string;
}>;

export type BookingError = 'required' | 'past' | 'tooShort' | 'tooLong';

export type BookingErrors = Partial<
  Record<'day' | 'time' | 'address' | 'description', BookingError>
>;

// The day and the time in the clock of the phone, as one moment; null while one of them is missing.
export function scheduledAt(day: Date | null, time: Time | null): Date | null {
  if (!day || !time) return null;
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), time.hours, time.minutes);
}

function textError(value: string, min: number, max: number): BookingError | undefined {
  const length = value.trim().length;
  if (length === 0) return 'required';
  if (length < min) return 'tooShort';
  return length > max ? 'tooLong' : undefined;
}

export function validateBooking(draft: BookingDraft, now: Date): BookingErrors {
  const errors: BookingErrors = {};
  if (!draft.day) errors.day = 'required';
  if (!draft.time) errors.time = 'required';
  const moment = scheduledAt(draft.day, draft.time);
  // A day in the past can not be picked, so a moment in the past is a matter of the hour.
  if (moment && moment.getTime() <= now.getTime()) errors.time = 'past';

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
