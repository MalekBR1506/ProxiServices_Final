import { ApiError } from '@/lib/api';

import { scheduledAt, type BookingDraft } from './form';

// What the form sends to POST /api/bookings and how its refusals are shown (docs/api-contract.md,
// "Create a booking"). Pure functions: tested in __tests__/booking-form.test.ts.

export type BookingBody = {
  providerId: string;
  serviceId?: string;
  // Left out for an urgent request: the server sets the time.
  scheduledAt?: string;
  urgent?: true;
  address: string;
  description: string;
};

// Null while the day or the time is missing (not for an urgent request): validateBooking refuses such a
// draft first.
export function buildBookingBody(providerId: string, draft: BookingDraft): BookingBody | null {
  const moment = draft.urgent ? null : scheduledAt(draft.day, draft.time);
  if (!draft.urgent && !moment) return null;
  return {
    providerId,
    ...(draft.serviceId ? { serviceId: draft.serviceId } : {}),
    ...(draft.urgent ? { urgent: true as const } : { scheduledAt: moment?.toISOString() }),
    address: draft.address.trim(),
    description: draft.description.trim(),
  };
}

export type ServerFieldError =
  'invalid' | 'slotTaken' | 'invalidSlot' | 'outOfRange' | 'outsideHours';

export type ServerErrors = Partial<
  Record<'serviceId' | 'day' | 'time' | 'urgent' | 'address' | 'description', ServerFieldError>
>;

export type SubmitFailure = 'fields' | 'slotTaken' | 'unavailable' | 'network' | 'generic';

// The name of a field in the body, and the field of the form that shows its error.
const FORM_FIELDS = {
  serviceId: 'serviceId',
  scheduledAt: 'time',
  address: 'address',
  description: 'description',
} as const;

// The errors to put under the fields, and the message of the toast (null: nothing to say, the
// expired session already logs the user out). The server `message` is English: never shown.
export function readSubmitError(error: unknown): {
  fields: ServerErrors;
  failure: SubmitFailure | null;
} {
  if (!(error instanceof ApiError)) return { fields: {}, failure: 'generic' };
  if (error.code === 'UNAUTHENTICATED') return { fields: {}, failure: null };
  if (error.code === 'SLOT_TAKEN') return { fields: { time: 'slotTaken' }, failure: 'slotTaken' };
  if (error.code === 'INVALID_SLOT') return { fields: { time: 'invalidSlot' }, failure: 'fields' };
  if (error.code === 'OUT_OF_RANGE') return { fields: { day: 'outOfRange' }, failure: 'fields' };
  if (error.code === 'OUTSIDE_HOURS') {
    return { fields: { urgent: 'outsideHours' }, failure: 'fields' };
  }
  if (error.code === 'NETWORK_ERROR') return { fields: {}, failure: 'network' };
  if (error.status === 404) return { fields: {}, failure: 'unavailable' };

  const fields: ServerErrors = {};
  for (const [name, field] of Object.entries(FORM_FIELDS)) {
    if (error.fields?.[name]) fields[field] = 'invalid';
  }
  return { fields, failure: Object.keys(fields).length > 0 ? 'fields' : 'generic' };
}
