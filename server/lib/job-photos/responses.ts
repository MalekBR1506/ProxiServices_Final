import { authJson } from '@/lib/auth/responses';
import { bookingNotFound } from '@/lib/booking/responses';

import { MAX_JOB_PHOTOS, type Refusal } from './service';

// Answers of the job photo routes (docs/api-contract.md, "Job photos"), in the contract shape
// { error: { code, message } }. Every answer is `no-store` (authJson).

// 403: the caller is not the provider of this booking (its client, or another provider).
export function notTheProvider(): Response {
  return authJson(
    {
      error: {
        code: 'FORBIDDEN',
        message: 'Only the provider of this booking can change its photos.',
      },
    },
    403,
  );
}

// 409: the job has not started (or the booking was declined or cancelled).
export function photosNotAllowed(): Response {
  return authJson(
    {
      error: {
        code: 'PHOTOS_NOT_ALLOWED',
        message:
          'Photos can be changed only while the job is in progress or after it is completed.',
      },
    },
    409,
  );
}

// 409: the booking already has the most photos.
export function tooManyPhotos(): Response {
  return authJson(
    {
      error: {
        code: 'TOO_MANY_PHOTOS',
        message: `A booking can have ${MAX_JOB_PHOTOS} photos at most.`,
      },
    },
    409,
  );
}

// 404: the photo does not exist, or is not one of this booking.
export function photoNotFound(): Response {
  return authJson({ error: { code: 'NOT_FOUND', message: 'Photo not found.' } }, 404);
}

export function refused(refusal: Refusal): Response {
  switch (refusal.kind) {
    case 'not-found':
      return bookingNotFound();
    case 'forbidden':
      return notTheProvider();
    case 'wrong-status':
      return photosNotAllowed();
  }
}
