import { api, ApiError } from './api';

// The before / after photos of a job (docs/api-contract.md, "Job photos"). Without React, so the
// helpers are tested in __tests__/job-photos.test.ts.
//
// Privacy: a photo can show the inside of a client's home. It is private by default; the provider
// chooses which ones appear in the "Réalisations" of their public profile.

export type JobPhotoKind = 'BEFORE' | 'AFTER';

export type JobPhoto = Readonly<{
  id: string;
  url: string;
  kind: JobPhotoKind;
  isPublic: boolean;
  // ISO date.
  createdAt: string;
}>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

// The photos of an answer, keeping only well-formed ones: [] when there is no list (an older server).
export function readJobPhotos(value: unknown): JobPhoto[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item): JobPhoto[] => {
    if (
      !isRecord(item) ||
      typeof item.id !== 'string' ||
      typeof item.url !== 'string' ||
      (item.kind !== 'BEFORE' && item.kind !== 'AFTER')
    ) {
      return [];
    }
    return [
      {
        id: item.id,
        url: item.url,
        kind: item.kind,
        isPublic: item.isPublic === true,
        createdAt: typeof item.createdAt === 'string' ? item.createdAt : '',
      },
    ];
  });
}

// The i18n key of the word of a photo: "Avant" or "Après".
export function kindLabelKey(kind: JobPhotoKind): string {
  return kind === 'BEFORE' ? 'jobPhotos.before' : 'jobPhotos.after';
}

// ---------- Adding photos (the step after "Terminer") ----------

// At most this many photos per booking (the server checks it too: 409 TOO_MANY_PHOTOS).
export const MAX_JOB_PHOTOS = 3;
// The photo that is sent: its longest side is at most this many px, in JPEG with this quality (0 to 1).
// About 150 to 300 KB, far below the 2 MB limit of the server.
export const JOB_PHOTO_SIDE = 1280;
export const JOB_PHOTO_QUALITY = 0.7;

// How many photos can still be added.
export function photosLeft(count: number): number {
  return Math.max(0, MAX_JOB_PHOTOS - count);
}

// The size of a picture once its longest side is at most `max`, keeping its shape. A smaller picture
// keeps its size (it is never made bigger).
export function fitInside(
  { width, height }: { width: number; height: number },
  max: number = JOB_PHOTO_SIDE,
): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height, 1));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

const photosPath = (bookingId: string) => `/api/bookings/${encodeURIComponent(bookingId)}/photos`;
const photoPath = (bookingId: string, photoId: string) =>
  `${photosPath(bookingId)}/${encodeURIComponent(photoId)}`;

// The multipart body of POST /api/bookings/{id}/photos. React Native sends a file from its local uri.
export function jobPhotoForm(uri: string, kind: JobPhotoKind): FormData {
  const form = new FormData();
  form.append('photo', { uri, name: 'job.jpg', type: 'image/jpeg' } as unknown as Blob);
  form.append('kind', kind);
  return form;
}

export async function uploadJobPhoto(
  bookingId: string,
  uri: string,
  kind: JobPhotoKind,
): Promise<JobPhoto> {
  const { photo } = await api.post<{ photo: JobPhoto }>(
    photosPath(bookingId),
    jobPhotoForm(uri, kind),
  );
  return photo;
}

export async function deleteJobPhoto(bookingId: string, photoId: string): Promise<void> {
  await api.delete(photoPath(bookingId, photoId));
}

// The i18n key of the message to show when adding or changing a photo failed.
export function jobPhotoErrorKey(error: unknown): string {
  if (error instanceof ApiError) {
    switch (error.code) {
      case 'TOO_MANY_PHOTOS':
        return 'jobPhotos.tooMany';
      case 'PHOTOS_NOT_ALLOWED':
        return 'jobPhotos.notAllowed';
      case 'FILE_TOO_LARGE':
        return 'photo.tooLarge';
      case 'UNSUPPORTED_FILE_TYPE':
        return 'photo.badType';
      case 'NETWORK_ERROR':
        return 'errors.network';
    }
  }
  return 'jobPhotos.failed';
}

// ---------- Portfolio ("Réalisations") ----------

// A public photo on the public provider page: no booking, no client.
export type PortfolioPhoto = Readonly<{ id: string; url: string; kind: JobPhotoKind }>;

// The photos of the "Réalisations" section, from `portfolio` of GET /api/providers/{id}. The server
// sends only public photos; a photo that says it is not public is still left out, to be safe.
export function readPortfolio(value: unknown): PortfolioPhoto[] {
  if (!Array.isArray(value)) return [];
  return readJobPhotos(
    value.map((item: unknown) =>
      isRecord(item) && item.isPublic === undefined ? { ...item, isPublic: true } : item,
    ),
  )
    .filter((photo) => photo.isPublic)
    .map(({ id, url, kind }) => ({ id, url, kind }));
}

// One photo of "Mes réalisations" (GET /api/provider/photos), public or not, with its booking.
export type MyJobPhoto = JobPhoto &
  Readonly<{ booking: { id: string; serviceTitle: string | null; completedAt: string | null } }>;

export const MY_PHOTOS_PATH = '/api/provider/photos';

export async function setJobPhotoPublic(
  bookingId: string,
  photoId: string,
  isPublic: boolean,
): Promise<JobPhoto> {
  const { photo } = await api.patch<{ photo: JobPhoto }>(photoPath(bookingId, photoId), {
    isPublic,
  });
  return photo;
}
