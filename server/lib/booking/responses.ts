import type { BookingStatus } from '@/app/generated/prisma/client';
import { validationErrorResponse } from '@/lib/api-error';
import { authJson } from '@/lib/auth/responses';

// Answers of the booking routes, in the contract shape { error: { code, message } }. Every answer of
// a booking route is `no-store`: a booking holds an address and phone numbers.

// The 400 answers come from the shared helpers (lib/api-error.ts, lib/auth/request.ts), which do not
// say how to cache them.
export function withNoStore(response: Response): Response {
  response.headers.set('Cache-Control', 'no-store');
  return response;
}

export function bookingCreated(booking: unknown): Response {
  return authJson({ booking }, 201);
}

// 404: the provider does not exist, or is not open to bookings (not APPROVED).
export function providerNotFound(): Response {
  return authJson({ error: { code: 'NOT_FOUND', message: 'Provider not found.' } }, 404);
}

// 404: the booking does not exist, or it is not the caller's. The same answer for both, so nobody
// can find out that a booking of somebody else exists.
export function bookingNotFound(): Response {
  return authJson({ error: { code: 'NOT_FOUND', message: 'Booking not found.' } }, 404);
}

// 400: the service is not one of the provider's services (or does not exist).
export function serviceNotOfProvider(): Response {
  return withNoStore(validationErrorResponse({ serviceId: 'Must be a service of this provider' }));
}

// 400: the time is not one of the bookable slots (lib/booking/slot.ts).
export function invalidSlot(): Response {
  return authJson(
    {
      error: {
        code: 'INVALID_SLOT',
        message:
          'Bookings are possible from 07:00 to 20:00, every 30 minutes (Tunisia time), ' +
          'at least 2 hours ahead.',
      },
    },
    400,
  );
}

// 400: accepting an urgent request needs an arrival time that is now or later, within 12 hours; any
// other booking has none.
export function invalidArrival(reason: 'required' | 'not-allowed' | 'out-of-range'): Response {
  const message = {
    required: 'Required for an urgent request',
    'not-allowed': 'Only an urgent request has an arrival time',
    'out-of-range': 'Must be from now to 12 hours ahead',
  }[reason];
  return withNoStore(validationErrorResponse({ arrivalAt: message }));
}

// 400: an urgent request outside the hours when providers can be asked (lib/booking/slot.ts).
export function outsideHours(): Response {
  return authJson(
    {
      error: {
        code: 'OUTSIDE_HOURS',
        message: 'Urgent requests are possible from 07:00 to 20:00 (Tunisia time).',
      },
    },
    400,
  );
}

// 400: the day is in the past or too far ahead.
export function outOfRange(): Response {
  return authJson(
    {
      error: {
        code: 'OUT_OF_RANGE',
        message: 'Bookings are possible from today to 28 days ahead.',
      },
    },
    400,
  );
}

// 409: the provider already has an active booking at that time.
export function slotTaken(): Response {
  return authJson(
    { error: { code: 'SLOT_TAKEN', message: 'The provider is already booked at that time.' } },
    409,
  );
}

// 409: the current status of the booking does not allow this change (docs/bookings.md). `from` is the
// status of the booking now, `to` the status that was asked for, so the app can tell the user why.
export function invalidTransition(from: BookingStatus, to: BookingStatus): Response {
  return authJson(
    {
      error: {
        code: 'INVALID_TRANSITION',
        message: 'The booking cannot change to this status from its current status.',
        from,
        to,
      },
    },
    409,
  );
}

// 409: the request was not answered in time (lib/booking/expire.ts).
export function requestExpired(): Response {
  return authJson(
    {
      error: {
        code: 'REQUEST_EXPIRED',
        message: 'This request has expired and can no longer be answered.',
      },
    },
    409,
  );
}

// 409: a job can not be started before the day of the visit (docs/bookings.md).
export function bookingTooEarly(): Response {
  return authJson(
    {
      error: {
        code: 'BOOKING_TOO_EARLY',
        message: 'The job can only be started from the day of the booking.',
      },
    },
    409,
  );
}
