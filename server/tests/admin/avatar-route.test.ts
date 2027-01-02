import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DELETE } from '@/app/api/admin/providers/[id]/avatar/route';
import { signToken } from '@/lib/auth/session';

// DELETE /api/admin/providers/{id}/avatar. No database: Prisma is a fake with a users table and a
// provider profiles table; the storage is replaced by a spy (the files are covered by
// tests/media/storage.test.ts).

type Row = Record<string, unknown>;
const { db, deleteFile } = vi.hoisted(() => ({
  db: { users: [] as Row[], profiles: [] as Row[] },
  deleteFile: vi.fn(async () => undefined),
}));

vi.mock('@/lib/storage', () => ({ deleteFile, saveFile: vi.fn() }));

vi.mock('@/lib/prisma', () => {
  const pick = (row: Row, select: Row) =>
    Object.fromEntries(Object.keys(select).map((key) => [key, row[key] ?? null]));
  return {
    prisma: {
      user: {
        findUnique: async ({ where, select }: { where: { id: string }; select: Row }) => {
          const row = db.users.find((user) => user.id === where.id);
          return row ? pick(row, select) : null;
        },
        update: async ({ where, data }: { where: { id: string }; data: Row }) => {
          const row = db.users.find((user) => user.id === where.id);
          if (!row) throw new Error('not found');
          Object.assign(row, data);
          return row;
        },
      },
      providerProfile: {
        findUnique: async ({ where, select }: { where: { id: string }; select: Row }) => {
          const row = db.profiles.find((profile) => profile.id === where.id);
          return row ? pick(row, select) : null;
        },
      },
    },
  };
});

const SECRET = 'test-secret-for-admin-avatar-tests-0123456789abcdef';
const PHOTO = 'https://abc.public.blob.vercel-storage.com/avatars/face.jpg';

function user(id: string, role: string, avatarUrl: string | null = null): Row {
  return {
    id,
    name: `Name of ${id}`,
    email: `${id}@test.tn`,
    phone: '+21622123456',
    role,
    avatarUrl,
    deletedAt: null,
    createdAt: new Date('2026-12-01T10:00:00Z'),
  };
}

beforeEach(() => {
  vi.stubEnv('JWT_SECRET', SECRET);
  deleteFile.mockClear();
  db.users = [
    user('admin-1', 'ADMIN'),
    user('client-1', 'CLIENT'),
    user('provider-user-1', 'PROVIDER', PHOTO),
  ];
  db.profiles = [{ id: 'profile-1', userId: 'provider-user-1', status: 'APPROVED' }];
});

afterEach(() => {
  vi.unstubAllEnvs();
});

async function remove(id: string, as?: { userId: string; role: 'ADMIN' | 'CLIENT' | 'PROVIDER' }) {
  const headers: Record<string, string> = {};
  if (as) headers.Authorization = `Bearer ${await signToken(as)}`;
  return DELETE(
    new Request(`http://localhost/api/admin/providers/${id}/avatar`, {
      method: 'DELETE',
      headers,
    }),
    { params: Promise.resolve({ id }) },
  );
}

describe('DELETE /api/admin/providers/{id}/avatar: who can call it', () => {
  it('401 without a token, and the photo stays', async () => {
    const response = await remove('profile-1');
    expect(response.status).toBe(401);
    expect(db.users[2].avatarUrl).toBe(PHOTO);
    expect(deleteFile).not.toHaveBeenCalled();
  });

  it('403 FORBIDDEN for a client, and the photo stays', async () => {
    const response = await remove('profile-1', { userId: 'client-1', role: 'CLIENT' });
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({
      error: { code: 'FORBIDDEN', message: "You don't have access to this." },
    });
    expect(db.users[2].avatarUrl).toBe(PHOTO);
    expect(deleteFile).not.toHaveBeenCalled();
  });

  it('403 FORBIDDEN for a provider, even for their own profile', async () => {
    const response = await remove('profile-1', { userId: 'provider-user-1', role: 'PROVIDER' });
    expect(response.status).toBe(403);
    expect(db.users[2].avatarUrl).toBe(PHOTO);
    expect(deleteFile).not.toHaveBeenCalled();
  });
});

describe('DELETE /api/admin/providers/{id}/avatar: an admin', () => {
  const admin = { userId: 'admin-1', role: 'ADMIN' as const };

  it('removes the photo of the provider and deletes the file', async () => {
    const response = await remove('profile-1', admin);
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(await response.json()).toEqual({ avatarUrl: null });
    expect(db.users[2].avatarUrl).toBeNull();
    expect(deleteFile).toHaveBeenCalledWith(PHOTO);
  });

  it('answers 200 when the provider has no photo, and deletes nothing', async () => {
    db.users[2].avatarUrl = null;
    const response = await remove('profile-1', admin);
    expect(response.status).toBe(200);
    expect(deleteFile).not.toHaveBeenCalled();
  });

  it('404 NOT_FOUND for an unknown or a bad id', async () => {
    for (const id of ['nope', 'x'.repeat(65)]) {
      const response = await remove(id, admin);
      expect(response.status).toBe(404);
      expect((await response.json()).error.code).toBe('NOT_FOUND');
    }
    expect(db.users[2].avatarUrl).toBe(PHOTO);
  });
});
