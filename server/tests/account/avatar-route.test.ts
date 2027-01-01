import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DELETE, PUT } from '@/app/api/account/avatar/route';
import { AVATAR_MAX_BYTES } from '@/lib/account/avatar';
import { signToken } from '@/lib/auth/session';
import { detectImageType } from '@/lib/media/image-type';
import { saveFile } from '@/lib/storage';

// PUT and DELETE /api/account/avatar. Prisma is a fake with one users table; the files go to a
// temporary folder through the development storage of lib/storage.ts (no Vercel Blob).

type Row = Record<string, unknown>;
const { db, update } = vi.hoisted(() => ({
  db: { users: [] as Row[] },
  update: { fail: false },
}));

vi.mock('@/lib/prisma', () => ({
  prisma: {
    user: {
      findUnique: async ({ where, select }: { where: { id: string }; select: Row }) => {
        const row = db.users.find((user) => user.id === where.id);
        if (!row) return null;
        return Object.fromEntries(Object.keys(select).map((key) => [key, row[key] ?? null]));
      },
      update: async ({ where, data }: { where: { id: string }; data: Row }) => {
        if (update.fail) throw new Error('database down');
        const row = db.users.find((user) => user.id === where.id);
        if (!row) throw new Error('not found');
        Object.assign(row, data);
        return row;
      },
    },
  },
}));

const SECRET = 'test-secret-for-avatar-route-tests-0123456789abcdef';
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46]);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d]);
const WEBP = new Uint8Array(
  [...'RIFF']
    .map((c) => c.charCodeAt(0))
    .concat(
      [0x24, 0, 0, 0],
      [...'WEBPVP8 '].map((c) => c.charCodeAt(0)),
    ),
);
const GIF = new Uint8Array([...'GIF89a'].map((c) => c.charCodeAt(0)));

let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), 'proxi-avatars-'));
  vi.stubEnv('JWT_SECRET', SECRET);
  vi.stubEnv('UPLOADS_DIR', dir);
  vi.stubEnv('NODE_ENV', 'development');
  update.fail = false;
  db.users = [
    {
      id: 'u1',
      name: 'Amine',
      email: 'u1@test.tn',
      phone: '+21622123456',
      role: 'CLIENT',
      avatarUrl: null,
      deletedAt: null,
      createdAt: new Date('2026-12-01T10:00:00Z'),
    },
  ];
});

afterEach(async () => {
  vi.unstubAllEnvs();
  await rm(dir, { recursive: true, force: true });
});

async function bearer(id = 'u1') {
  return `Bearer ${await signToken({ userId: id, role: 'CLIENT' })}`;
}

function put(body: BodyInit | null, authorization?: string, headers: Record<string, string> = {}) {
  return PUT(
    new Request('http://192.168.1.20:3000/api/account/avatar', {
      method: 'PUT',
      body,
      headers: { ...(authorization ? { Authorization: authorization } : {}), ...headers },
    }),
  );
}

function photoForm(bytes: Uint8Array, name = 'photo.jpg', type = 'image/jpeg'): FormData {
  const form = new FormData();
  form.append('photo', new Blob([new Uint8Array(bytes)], { type }), name);
  return form;
}

async function storedFiles(): Promise<string[]> {
  try {
    return await readdir(path.join(dir, 'avatars'));
  } catch {
    return [];
  }
}

describe('detectImageType', () => {
  it('reads the type from the first bytes', () => {
    expect(detectImageType(JPEG)).toBe('image/jpeg');
    expect(detectImageType(PNG)).toBe('image/png');
    expect(detectImageType(WEBP)).toBe('image/webp');
    expect(detectImageType(GIF)).toBeNull();
    expect(detectImageType(new Uint8Array())).toBeNull();
    expect(
      detectImageType(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"/>')),
    ).toBeNull();
  });
});

describe('PUT /api/account/avatar', () => {
  it('answers 401 without a valid token', async () => {
    const response = await put(photoForm(JPEG));
    expect(response.status).toBe(401);
    expect((await response.json()).error.code).toBe('UNAUTHENTICATED');
    expect(await storedFiles()).toEqual([]);
  });

  it('stores a JPEG, PNG or WebP and saves its URL', async () => {
    for (const [bytes, extension] of [
      [JPEG, 'jpg'],
      [PNG, 'png'],
      [WEBP, 'webp'],
    ] as const) {
      const response = await put(photoForm(bytes), await bearer());
      expect(response.status).toBe(200);
      expect(response.headers.get('Cache-Control')).toBe('no-store');
      const { avatarUrl } = await response.json();
      // In development the URL has no host: the laptop address changes, the app adds its own.
      expect(avatarUrl).toMatch(new RegExp(`^/api/uploads/avatars/[a-f0-9]{32}\\.${extension}$`));
      expect(db.users[0].avatarUrl).toBe(avatarUrl);
    }
    // Each new photo deleted the one before: one file left.
    expect(await storedFiles()).toHaveLength(1);
  });

  it('reads the type from the content, not from the name or the type sent', async () => {
    const response = await put(photoForm(GIF, 'photo.jpg', 'image/jpeg'), await bearer());
    expect(response.status).toBe(415);
    expect(await response.json()).toEqual({
      error: { code: 'UNSUPPORTED_FILE_TYPE', message: 'The photo must be a JPEG, PNG or WebP.' },
    });
    expect(db.users[0].avatarUrl).toBeNull();
    expect(await storedFiles()).toEqual([]);

    const renamed = await put(photoForm(PNG, 'photo.gif', 'image/gif'), await bearer());
    expect(renamed.status).toBe(200);
  });

  it('answers 413 for a photo over 2 MB', async () => {
    const big = new Uint8Array(AVATAR_MAX_BYTES + 1);
    big.set(JPEG);
    const response = await put(photoForm(big), await bearer());
    expect(response.status).toBe(413);
    expect((await response.json()).error.code).toBe('FILE_TOO_LARGE');
    expect(await storedFiles()).toEqual([]);
  });

  it('answers 413 at once when Content-Length is far too big', async () => {
    const response = await put('x', await bearer(), {
      'Content-Length': String(10 * 1024 * 1024),
      'Content-Type': 'multipart/form-data; boundary=x',
    });
    expect(response.status).toBe(413);
  });

  it('accepts a photo of exactly 2 MB', async () => {
    const limit = new Uint8Array(AVATAR_MAX_BYTES);
    limit.set(JPEG);
    expect((await put(photoForm(limit), await bearer())).status).toBe(200);
  });

  it('answers 400 VALIDATION_ERROR without a photo', async () => {
    const empty = await put(new FormData(), await bearer());
    expect(empty.status).toBe(400);
    expect(await empty.json()).toEqual({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Some fields are invalid.',
        fields: { photo: 'Required' },
      },
    });

    const text = new FormData();
    text.append('photo', 'not a file');
    expect((await put(text, await bearer())).status).toBe(400);

    const json = await put('{"photo":"x"}', await bearer(), { 'Content-Type': 'application/json' });
    expect(json.status).toBe(400);
    expect((await json.json()).error.fields).toHaveProperty('photo');
  });

  it('keeps the old photo and stores nothing when the database fails', async () => {
    const old = await saveFile({ folder: 'avatars', bytes: JPEG, contentType: 'image/jpeg' });
    db.users[0].avatarUrl = old.url;
    update.fail = true;
    await expect(put(photoForm(PNG), await bearer())).rejects.toThrow('database down');
    expect(db.users[0].avatarUrl).toBe(old.url);
    expect(await storedFiles()).toEqual([old.url.split('/').pop()]);
  });
});

describe('DELETE /api/account/avatar', () => {
  function remove(authorization?: string) {
    return DELETE(
      new Request('http://localhost/api/account/avatar', {
        method: 'DELETE',
        headers: authorization ? { Authorization: authorization } : {},
      }),
    );
  }

  it('answers 401 without a valid token', async () => {
    expect((await remove()).status).toBe(401);
  });

  it('removes the photo and its file', async () => {
    const old = await saveFile({ folder: 'avatars', bytes: JPEG, contentType: 'image/jpeg' });
    db.users[0].avatarUrl = old.url;
    const response = await remove(await bearer());
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ avatarUrl: null });
    expect(db.users[0].avatarUrl).toBeNull();
    expect(await storedFiles()).toEqual([]);
  });

  it('is fine when there is no photo', async () => {
    const response = await remove(await bearer());
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ avatarUrl: null });
  });
});
