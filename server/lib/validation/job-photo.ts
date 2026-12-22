import { z } from 'zod';

import type { JobPhotoKind } from '../../app/generated/prisma/client';

// Input rules of the job photo routes (docs/api-contract.md, "Job photos").

// Typed against the Prisma enum, so a value that does not exist is a type error.
export const JOB_PHOTO_KINDS = ['BEFORE', 'AFTER'] as const satisfies readonly JobPhotoKind[];

// The "kind" field of the multipart form of POST /api/bookings/{id}/photos.
export const jobPhotoKindSchema = z.object({
  kind: z.enum(JOB_PHOTO_KINDS, { error: 'Must be BEFORE or AFTER' }),
});

// The body of PATCH /api/bookings/{id}/photos/{photoId}.
export const jobPhotoPublishSchema = z.object({
  isPublic: z.boolean({ error: 'Must be true or false' }),
});
