import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DELETE, PATCH } from '@/app/api/bookings/[id]/photos/[photoId]/route';
import { POST } from '@/app/api/bookings/[id]/photos/route';
import { GET as myPhotos } from '@/app/api/provider/photos/route';
import type { Role } from '@/app/generated/prisma/client';
import { signToken } from '@/lib/auth/session';
import { JOB_PHOTO_MAX_BYTES, MAX_JOB_PHOTOS } from '@/lib/job-photos/service';
import { saveFile } from '@/lib/storage';

// The job photo routes (docs/api-contract.md, "Job photos"). No database and no file: Prisma is an
// in-memory fake of the users, bookings and job photos, and the storage (lib/storage.ts) is a fake
// that records what is stored and deleted.

type Row = Record<string, unknown>;
type Booking = { id: string; status: string; providerUserId: string; serviceTitle: string | null };
type Photo = {
  id: string;
  bookingId: string;
  url: string;
  kind: string;
  isPublic: boolean;
  createdAt: Date;
};

const { db, storage } = vi.hoisted(() => ({
  db: { users: [] as Row[], bookings: [] as Booking[], photos: [] as Photo[], nextId: 1 },
  storage: { saved: [] as string[], deleted: [] as string[] },
}));

vi.mock('@/lib/storage', () => ({
  saveFile: vi.fn(async ({ folder }: { folder: string }) => {
    const url = `http://localhost/api/uploads/${folder}/file-${storage.saved.length + 1}.jpg`;
    storage.saved.push(url);
    return { url };
  }),
  deleteFile: vi.fn(async (url: string) => {
    storage.deleted.push(url);
  }),
}));

vi.mock('@/lib/prisma', () => {
  const pick = (row: Row | undefined, select: Row) =>
    row ? Object.fromEntries(Object.keys(select).map((key) => [key, row[key] ?? null])) : null;
  const photoRow = (photo: Photo, select: Row) => {
    const out: Row = {};
    for (const key of Object.keys(select)) {
      if (key === 'booking') {
        const booking = db.bookings.find((item) => item.id === photo.bookingId);
        out.booking = {
          id: booking?.id,
          completedAt: null,
          service: booking?.serviceTitle ? { title: booking.serviceTitle } : null,
        };
      } else {
        out[key] = (photo as unknown as Row)[key];
      }
    }
    return out;
  };
  const bookingFindUnique = async ({ where }: { where: { id: string } }) => {
    const booking = db.bookings.find((item) => item.id === where.id);
    if (!booking) return null;
    return {
      status: booking.status,
      provider: { userId: booking.providerUserId },
      _count: { photos: db.photos.filter((photo) => photo.bookingId === booking.id).length },
    };
  };
  const jobPhoto = {
    create: async ({ data, select }: { data: Row; select: Row }) => {
      const photo: Photo = {
        id: `photo-${db.nextId++}`,
        bookingId: data.bookingId as string,
        url: data.url as string,
        kind: data.kind as string,
        isPublic: false,
        createdAt: new Date(),
      };
      db.photos.push(photo);
      return photoRow(photo, select);
    },
    findFirst: async ({ where, select }: { where: Row; select: Row }) => {
      const photo = db.photos.find(
        (item) => item.id === where.id && item.bookingId === where.bookingId,
      );
      return photo ? photoRow(photo, select) : null;
    },
    delete: async ({ where }: { where: { id: string } }) => {
      db.photos = db.photos.filter((item) => item.id !== where.id);
    },
    update: async ({ where, data, select }: { where: { id: string }; data: Row; select: Row }) => {
      const photo = db.photos.find((item) => item.id === where.id) as Photo;
      Object.assign(photo, data);
      return photoRow(photo, select);
    },
    findMany: async ({ where, select }: { where: Row; select: Row }) => {
      const userId = (where.booking as { provider: { userId: string } }).provider.userId;
      return db.photos
        .filter(
          (photo) =>
            db.bookings.find((booking) => booking.id === photo.bookingId)?.providerUserId ===
            userId,
        )
        .map((photo) => photoRow(photo, select));
    },
  };
  const tx = {
    $queryRaw: async () => [],
    booking: { findUnique: bookingFindUnique },
    jobPhoto,
  };
  return {
    prisma: {
      user: {
        findUnique: async ({ where, select }: { where: Row; select: Row }) =>
          pick(
            db.users.find((user) => user.id === where.id),
            select,
          ),
      },
      booking: { findUnique: bookingFindUnique },
      jobPhoto,
      $transaction: (work: (client: typeof tx) => unknown) => work(tx),
    },
  };
});

const SECRET = 'test-secret-for-job-photo-tests-0123456789abcdef';
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46]);
const GIF = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0, 0, 0, 0]);

function user(id: string, role: Role): Row {
  return { id, role, name: id, email: `${id}@test.tn`, deletedAt: null };
}

async function bearer(userId: string, role: Role) {
  return `Bearer ${await signToken({ userId, role })}`;
}
const provider = () => bearer('provider-user-1', 'PROVIDER');

function photoForm(bytes: Uint8Array = JPEG, kind: string | null = 'AFTER'): FormData {
  const form = new FormData();
  form.append('photo', new Blob([new Uint8Array(bytes)], { type: 'image/jpeg' }), 'photo.jpg');
  if (kind !== null) form.append('kind', kind);
  return form;
}

async function add(bookingId = 'booking-1', form: FormData = photoForm(), auth?: string) {
  const headers: Record<string, string> = { Authorization: auth ?? (await provider()) };
  return POST(
    new Request(`http://localhost/api/bookings/${bookingId}/photos`, {
      method: 'POST',
      headers,
      body: form,
    }),
    { params: Promise.resolve({ id: bookingId }) },
  );
}

async function remove(photoId: string, bookingId = 'booking-1', auth?: string) {
  return DELETE(
    new Request(`http://localhost/api/bookings/${bookingId}/photos/${photoId}`, {
      method: 'DELETE',
      headers: { Authorization: auth ?? (await provider()) },
    }),
    { params: Promise.resolve({ id: bookingId, photoId }) },
  );
}

async function publish(photoId: string, body: unknown, bookingId = 'booking-1', auth?: string) {
  return PATCH(
    new Request(`http://localhost/api/bookings/${bookingId}/photos/${photoId}`, {
      method: 'PATCH',
      headers: { Authorization: auth ?? (await provider()), 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ id: bookingId, photoId }) },
  );
}

function seedPhoto(id: string, bookingId = 'booking-1', isPublic = false): Photo {
  const photo: Photo = {
    id,
    bookingId,
    url: `http://localhost/api/uploads/jobs/${id}.jpg`,
    kind: 'BEFORE',
    isPublic,
    createdAt: new Date('2026-12-20T10:00:00Z'),
  };
  db.photos.push(photo);
  return photo;
}

beforeEach(() => {
  vi.stubEnv('JWT_SECRET', SECRET);
  db.users = [
    user('client-1', 'CLIENT'),
    user('provider-user-1', 'PROVIDER'),
    user('provider-user-2', 'PROVIDER'),
    user('admin-1', 'ADMIN'),
  ];
  db.bookings = [
    {
      id: 'booking-1',
      status: 'IN_PROGRESS',
      providerUserId: 'provider-user-1',
      serviceTitle: 'Fuite',
    },
    { id: 'booking-2', status: 'COMPLETED', providerUserId: 'provider-user-1', serviceTitle: null },
    { id: 'other', status: 'COMPLETED', providerUserId: 'provider-user-2', serviceTitle: null },
  ];
  db.photos = [];
  db.nextId = 1;
  storage.saved = [];
  storage.deleted = [];
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('POST /api/bookings/{id}/photos: who', () => {
  it('answers 401 without a token', async () => {
    const response = await POST(
      new Request('http://localhost/api/bookings/booking-1/photos', {
        method: 'POST',
        body: photoForm(),
      }),
      { params: Promise.resolve({ id: 'booking-1' }) },
    );
    expect(response.status).toBe(401);
  });

  it.each([
    ['the client of the booking', 'client-1', 'CLIENT'],
    ['another provider', 'provider-user-2', 'PROVIDER'],
    ['an admin', 'admin-1', 'ADMIN'],
  ] as const)('answers 403 to %s, and stores nothing', async (_who, id, role) => {
    const response = await add('booking-1', photoForm(), await bearer(id, role));

    expect(response.status).toBe(403);
    expect((await response.json()).error.code).toBe('FORBIDDEN');
    expect(db.photos).toEqual([]);
    expect(storage.saved).toEqual([]);
  });

  it('answers 404 for a booking that does not exist', async () => {
    expect((await add('nope')).status).toBe(404);
  });
});

describe('POST /api/bookings/{id}/photos: the booking status', () => {
  it.each(['PENDING', 'ACCEPTED', 'DECLINED', 'CANCELLED'])(
    'answers 409 PHOTOS_NOT_ALLOWED for a %s booking, and stores nothing',
    async (status) => {
      db.bookings[0].status = status;

      const response = await add();

      expect(response.status).toBe(409);
      expect((await response.json()).error.code).toBe('PHOTOS_NOT_ALLOWED');
      expect(storage.saved).toEqual([]);
    },
  );

  it.each(['IN_PROGRESS', 'COMPLETED'])('adds a photo to a %s booking', async (status) => {
    db.bookings[0].status = status;
    expect((await add()).status).toBe(201);
  });
});

describe('POST /api/bookings/{id}/photos: the photo', () => {
  it('stores it in "jobs" and answers 201 with a PRIVATE photo', async () => {
    const response = await add('booking-1', photoForm(JPEG, 'BEFORE'));

    expect(response.status).toBe(201);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    const { photo } = await response.json();
    expect(photo).toMatchObject({
      kind: 'BEFORE',
      isPublic: false,
      url: 'http://localhost/api/uploads/jobs/file-1.jpg',
    });
    expect(db.photos).toHaveLength(1);
  });

  it(`refuses a 4th photo with 409 TOO_MANY_PHOTOS (${MAX_JOB_PHOTOS} at most), and stores nothing`, async () => {
    for (let index = 0; index < MAX_JOB_PHOTOS; index += 1) {
      expect((await add()).status).toBe(201);
    }

    const response = await add();

    expect(response.status).toBe(409);
    expect((await response.json()).error.code).toBe('TOO_MANY_PHOTOS');
    expect(db.photos).toHaveLength(MAX_JOB_PHOTOS);
    expect(storage.saved).toHaveLength(MAX_JOB_PHOTOS);
  });

  it('deletes the stored file again when the 3 photos were reached during the upload', async () => {
    seedPhoto('a');
    seedPhoto('b');
    // Another upload finishes while this file is being stored.
    vi.mocked(saveFile).mockImplementationOnce(async () => {
      seedPhoto('c');
      return { url: 'http://localhost/api/uploads/jobs/late.jpg' };
    });

    const response = await add();

    expect(response.status).toBe(409);
    expect(db.photos).toHaveLength(MAX_JOB_PHOTOS);
    expect(storage.deleted).toEqual(['http://localhost/api/uploads/jobs/late.jpg']);
  });

  it('counts per booking: another booking can still have its 3', async () => {
    seedPhoto('a');
    seedPhoto('b');
    seedPhoto('c');
    expect((await add('booking-2')).status).toBe(201);
  });

  it('answers 415 UNSUPPORTED_FILE_TYPE for a file that is not a JPEG, PNG or WebP', async () => {
    const response = await add('booking-1', photoForm(GIF));

    expect(response.status).toBe(415);
    expect((await response.json()).error.code).toBe('UNSUPPORTED_FILE_TYPE');
    expect(storage.saved).toEqual([]);
  });

  it('answers 413 FILE_TOO_LARGE above 2 MB', async () => {
    const big = new Uint8Array(JOB_PHOTO_MAX_BYTES + 1);
    big.set(JPEG);

    const response = await add('booking-1', photoForm(big));

    expect(response.status).toBe(413);
    expect((await response.json()).error.code).toBe('FILE_TOO_LARGE');
    expect(storage.saved).toEqual([]);
  });

  it('accepts exactly 2 MB', async () => {
    const limit = new Uint8Array(JOB_PHOTO_MAX_BYTES);
    limit.set(JPEG);
    expect((await add('booking-1', photoForm(limit))).status).toBe(201);
  });

  it('answers 400 without a photo, or with a kind that is not BEFORE or AFTER', async () => {
    const empty = await add('booking-1', new FormData());
    expect(empty.status).toBe(400);
    expect((await empty.json()).error.fields.photo).toBeDefined();

    const wrongKind = await add('booking-1', photoForm(JPEG, 'DURING'));
    expect(wrongKind.status).toBe(400);
    expect((await wrongKind.json()).error.fields.kind).toBeDefined();

    const noKind = await add('booking-1', photoForm(JPEG, null));
    expect(noKind.status).toBe(400);
    expect(storage.saved).toEqual([]);
  });
});

describe('DELETE /api/bookings/{id}/photos/{photoId}', () => {
  it('deletes the photo and its file', async () => {
    const photo = seedPhoto('p-1');

    const response = await remove('p-1');

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ deleted: true });
    expect(db.photos).toEqual([]);
    expect(storage.deleted).toEqual([photo.url]);
  });

  it.each([
    ['the client of the booking', 'client-1', 'CLIENT'],
    ['another provider', 'provider-user-2', 'PROVIDER'],
  ] as const)('answers 403 to %s and keeps the photo', async (_who, id, role) => {
    seedPhoto('p-1');

    const response = await remove('p-1', 'booking-1', await bearer(id, role));

    expect(response.status).toBe(403);
    expect(db.photos).toHaveLength(1);
    expect(storage.deleted).toEqual([]);
  });

  it('answers 404 for a photo of another booking', async () => {
    seedPhoto('p-1', 'booking-2');
    expect((await remove('p-1', 'booking-1')).status).toBe(404);
    expect(db.photos).toHaveLength(1);
  });

  it('answers 409 when the booking is not IN_PROGRESS or COMPLETED', async () => {
    seedPhoto('p-1');
    db.bookings[0].status = 'CANCELLED';
    expect((await remove('p-1')).status).toBe(409);
  });
});

describe('PATCH /api/bookings/{id}/photos/{photoId}: the public flag', () => {
  it('a new photo is private; the provider makes it public, then private again', async () => {
    const { photo } = await (await add()).json();
    expect(photo.isPublic).toBe(false);

    const shown = await publish(photo.id, { isPublic: true });
    expect(shown.status).toBe(200);
    expect((await shown.json()).photo.isPublic).toBe(true);
    expect(db.photos[0].isPublic).toBe(true);

    const hidden = await publish(photo.id, { isPublic: false });
    expect((await hidden.json()).photo.isPublic).toBe(false);
    expect(db.photos[0].isPublic).toBe(false);
  });

  it.each([
    ['the client of the booking', 'client-1', 'CLIENT'],
    ['another provider', 'provider-user-2', 'PROVIDER'],
  ] as const)('answers 403 to %s: only the provider publishes', async (_who, id, role) => {
    seedPhoto('p-1');

    const response = await publish('p-1', { isPublic: true }, 'booking-1', await bearer(id, role));

    expect(response.status).toBe(403);
    expect(db.photos[0].isPublic).toBe(false);
  });

  it('answers 400 when isPublic is not a boolean', async () => {
    seedPhoto('p-1');
    const response = await publish('p-1', { isPublic: 'yes' });
    expect(response.status).toBe(400);
    expect((await response.json()).error.fields.isPublic).toBeDefined();
  });
});

describe('GET /api/provider/photos ("Mes réalisations")', () => {
  it('gives the provider all their photos, public or not, and none of another provider', async () => {
    seedPhoto('mine-private', 'booking-1', false);
    seedPhoto('mine-public', 'booking-2', true);
    seedPhoto('not-mine', 'other', true);

    const response = await myPhotos(
      new Request('http://localhost/api/provider/photos', {
        headers: { Authorization: await provider() },
      }),
    );

    expect(response.status).toBe(200);
    const { items } = await response.json();
    expect(items.map((item: { id: string }) => item.id).sort()).toEqual([
      'mine-private',
      'mine-public',
    ]);
    expect(items.find((item: { id: string }) => item.id === 'mine-private').booking).toEqual({
      id: 'booking-1',
      serviceTitle: 'Fuite',
      completedAt: null,
    });
  });

  it('answers 403 to a client', async () => {
    const response = await myPhotos(
      new Request('http://localhost/api/provider/photos', {
        headers: { Authorization: await bearer('client-1', 'CLIENT') },
      }),
    );
    expect(response.status).toBe(403);
  });
});
