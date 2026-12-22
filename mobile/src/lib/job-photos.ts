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
