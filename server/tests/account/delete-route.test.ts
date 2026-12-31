import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DELETE } from '@/app/api/account/route';
import { POST as login } from '@/app/api/auth/login/route';
import { GET as me } from '@/app/api/auth/me/route';
import { DELETED_NAME, deletedEmail } from '@/lib/account/delete';
import { hashPassword, verifyPassword } from '@/lib/auth/password';
import { signToken } from '@/lib/auth/session';

// DELETE /api/account. No database: Prisma is replaced by a fake with one user table, and every
// write of the transaction is recorded, so the tests check what the route asks for and in which
// order. The real database is covered by the curl test written in docs/api-contract.md.

type Row = Record<string, unknown>;
const { calls, db } = vi.hoisted(() => ({
  calls: [] as { name: string; args: unknown }[],
  // `voices`: the sounds of the voice messages of the user.
  db: { users: [] as Row[], voices: [] as string[] },
}));

// The files are not touched: deleteFile is recorded only.
const { deleteFile } = vi.hoisted(() => ({ deleteFile: vi.fn(async () => undefined) }));
vi.mock('@/lib/storage', () => ({ deleteFile }));

vi.mock('@/lib/prisma', () => {
  const record = (name: string, result: unknown = { count: 1 }) =>
    vi.fn(async (args: unknown) => {
      calls.push({ name, args });
      return result;
    });
  const tx = {
    user: {
      findUnique: async ({ where }: { where: { id: string } }) =>
        db.users.find((user) => user.id === where.id) ?? null,
      updateMany: async (args: { where: { id: string; deletedAt: null }; data: Row }) => {
        calls.push({ name: 'user.updateMany', args });
        const row = db.users.find((user) => user.id === args.where.id);
        if (!row || row.deletedAt !== null) return { count: 0 };
        Object.assign(row, args.data);
        return { count: 1 };
      },
    },
    booking: { updateMany: record('booking.updateMany') },
    bookingMessage: {
      findMany: vi.fn(async (args: unknown) => {
        calls.push({ name: 'bookingMessage.findMany', args });
        return db.voices.map((audioUrl) => ({ audioUrl }));
      }),
      deleteMany: record('bookingMessage.deleteMany'),
    },
    chatMessage: { deleteMany: record('chatMessage.deleteMany') },
    chatConversation: { deleteMany: record('chatConversation.deleteMany') },
    notification: { deleteMany: record('notification.deleteMany') },
    favourite: { deleteMany: record('favourite.deleteMany') },
    providerProfile: { updateMany: record('providerProfile.updateMany') },
  };
  return {
    prisma: {
      user: {
        findUnique: async ({ where, select }: { where: Row; select: Row }) => {
          const row = db.users.find((user) =>
            where.id !== undefined ? user.id === where.id : user.email === where.email,
          );
          if (!row) return null;
          return Object.fromEntries(Object.keys(select).map((key) => [key, row[key] ?? null]));
        },
      },
      $transaction: (work: (client: typeof tx) => unknown) => work(tx),
    },
  };
});

const SECRET = 'test-secret-for-delete-account-tests-0123456789abcdef';
const UNAUTHENTICATED = { error: { code: 'UNAUTHENTICATED', message: 'Not logged in.' } };

function user(id: string, role: string, passwordHash: string): Row {
  return {
    id,
    name: `Name of ${id}`,
    email: `${id}@test.tn`,
    phone: '+21622123456',
    passwordHash,
    role,
    deletedAt: null,
    createdAt: new Date('2026-12-01T10:00:00Z'),
  };
}

async function token(id: string, role = 'CLIENT') {
  return signToken({ userId: id, role: role as 'CLIENT' });
}

function del(bearer: string | null, body: unknown = { password: 'Demo1234' }): Promise<Response> {
  return DELETE(
    new Request('http://localhost/api/account', {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
        ...(bearer === null ? {} : { Authorization: `Bearer ${bearer}` }),
      },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
  );
}

const names = () => calls.map((call) => call.name);

beforeEach(async () => {
  vi.stubEnv('JWT_SECRET', SECRET);
  calls.length = 0;
  db.voices = [];
  deleteFile.mockClear();
  const hash = await hashPassword('Demo1234');
  db.users = [
    user('client-1', 'CLIENT', hash),
    user('provider-1', 'PROVIDER', hash),
    user('admin-1', 'ADMIN', hash),
  ];
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('DELETE /api/account: who can call it', () => {
  it('401 without a token, and nothing is written', async () => {
    const response = await del(null);

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual(UNAUTHENTICATED);
    expect(calls).toEqual([]);
  });

  it('403 for an ADMIN: an admin can not delete themselves this way', async () => {
    const response = await del(await token('admin-1', 'ADMIN'));

    expect(response.status).toBe(403);
    expect((await response.json()).error.code).toBe('FORBIDDEN');
    expect(calls).toEqual([]);
    expect(db.users[2].deletedAt).toBeNull();
  });
});

describe('DELETE /api/account: the body', () => {
  it.each([
    ['not JSON', 'not json'],
    ['a list', []],
    ['no password', {}],
    ['an empty password', { password: '' }],
    ['a password that is not a text', { password: 12345678 }],
  ])('400 VALIDATION_ERROR for %s, nothing is written', async (_label, body) => {
    const response = await del(await token('client-1'), body);

    expect(response.status).toBe(400);
    expect((await response.json()).error.code).toBe('VALIDATION_ERROR');
    expect(calls).toEqual([]);
  });

  it('400 with fields.password for a wrong password, and the account is untouched', async () => {
    const response = await del(await token('client-1'), { password: 'Wrong1234' });

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Some fields are invalid.',
        fields: { password: 'Wrong password' },
      },
    });
    expect(calls).toEqual([]);
    expect(db.users[0].deletedAt).toBeNull();
    expect(db.users[0].name).toBe('Name of client-1');
  });
});

describe('DELETE /api/account: a client', () => {
  it('200, then everything is done in the right order', async () => {
    const before = Date.now();
    const response = await del(await token('client-1'));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ deleted: true });
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    // A client has no provider profile to hide, but the call is harmless and keeps one code path.
    expect(names()).toEqual([
      'booking.updateMany',
      'bookingMessage.findMany',
      'bookingMessage.deleteMany',
      'chatMessage.deleteMany',
      'chatConversation.deleteMany',
      'notification.deleteMany',
      'favourite.deleteMany',
      'providerProfile.updateMany',
      'user.updateMany',
    ]);

    const row = db.users[0];
    expect(row.name).toBe(DELETED_NAME);
    expect(row.name).toBe('Utilisateur supprimé');
    expect(row.email).toBe('deleted-client-1@deleted.invalid');
    expect(row.email).toBe(deletedEmail('client-1'));
    expect(row.phone).toBeNull();
    expect((row.deletedAt as Date).getTime()).toBeGreaterThanOrEqual(before);
  });

  it('cancels only the bookings still to come that are PENDING or ACCEPTED, of the client or provider', async () => {
    await del(await token('client-1'));

    const { where, data } = calls[0].args as {
      where: {
        status: { in: string[] };
        scheduledAt: { gt: Date };
        OR: Record<string, unknown>[];
      };
      data: unknown;
    };
    expect(where.status).toEqual({ in: ['PENDING', 'ACCEPTED'] });
    expect(where.scheduledAt.gt).toBeInstanceOf(Date);
    expect(where.OR).toEqual([{ clientId: 'client-1' }, { provider: { userId: 'client-1' } }]);
    expect(data).toEqual({ status: 'CANCELLED' });
  });

  it('deletes the chat messages before the conversations, only those of the user', async () => {
    await del(await token('client-1'));

    expect(calls[3]).toEqual({
      name: 'chatMessage.deleteMany',
      args: { where: { conversation: { userId: 'client-1' } } },
    });
    expect(calls[4]).toEqual({
      name: 'chatConversation.deleteMany',
      args: { where: { userId: 'client-1' } },
    });
  });

  it('deletes the notifications of the user, and only theirs', async () => {
    await del(await token('client-1'));

    expect(calls.find((call) => call.name === 'notification.deleteMany')?.args).toEqual({
      where: { userId: 'client-1' },
    });
  });

  it('deletes the favourites of the user, and only theirs', async () => {
    await del(await token('client-1'));

    expect(calls.find((call) => call.name === 'favourite.deleteMany')?.args).toEqual({
      where: { userId: 'client-1' },
    });
  });

  it('replaces the password hash by a value no password can match', async () => {
    await del(await token('client-1'));

    const row = db.users[0];
    expect(row.passwordHash).toMatch(/^[0-9a-f]{64}$/);
    expect(await verifyPassword('Demo1234', String(row.passwordHash))).toBe(false);
  });

  it('removes the profile photo: avatarUrl cleared, then the file deleted', async () => {
    db.users[0].avatarUrl = '/api/uploads/avatars/0123456789abcdef0123456789abcdef.jpg';
    await del(await token('client-1'));

    expect(db.users[0].avatarUrl).toBeNull();
    expect(deleteFile).toHaveBeenCalledWith(
      '/api/uploads/avatars/0123456789abcdef0123456789abcdef.jpg',
    );
  });

  it('erases the voice messages of the user, then deletes their sounds', async () => {
    db.voices = [
      '/api/uploads/voice/0123456789abcdef0123456789abcdef.m4a',
      '/api/uploads/voice/fedcba9876543210fedcba9876543210.m4a',
    ];

    await del(await token('client-1'));

    const where = { senderId: 'client-1', audioUrl: { not: null } };
    expect(calls.find((call) => call.name === 'bookingMessage.deleteMany')?.args).toEqual({
      where,
    });
    expect(deleteFile).toHaveBeenCalledWith(db.voices[0]);
    expect(deleteFile).toHaveBeenCalledWith(db.voices[1]);
  });

  it('deletes no file for a wrong password', async () => {
    db.users[0].avatarUrl = '/api/uploads/avatars/0123456789abcdef0123456789abcdef.jpg';
    await del(await token('client-1'), { password: 'Wrong1234' });

    expect(db.users[0].avatarUrl).not.toBeNull();
    expect(deleteFile).not.toHaveBeenCalled();
  });
});

describe('DELETE /api/account: a provider', () => {
  it('hides the profile (SUSPENDED, empty bio and phone), then anonymises the user', async () => {
    const response = await del(await token('provider-1', 'PROVIDER'));

    expect(response.status).toBe(200);
    const profile = calls.find((call) => call.name === 'providerProfile.updateMany');
    expect(profile?.args).toEqual({
      where: { userId: 'provider-1' },
      data: { status: 'SUSPENDED', bio: '', phone: '', latitude: null, longitude: null },
    });
    expect(db.users[1].name).toBe(DELETED_NAME);
  });
});

describe('DELETE /api/account: nothing is erased when it is refused', () => {
  it('a wrong password deletes no notification and clears no location', async () => {
    await del(await token('provider-1', 'PROVIDER'), { password: 'Wrong1234' });

    expect(names()).not.toContain('notification.deleteMany');
    expect(names()).not.toContain('providerProfile.updateMany');
  });
});

describe('after the deletion', () => {
  it('the old token is refused: 401 on a private route', async () => {
    const old = await token('client-1');
    expect(
      (
        await me(
          new Request('http://localhost/api/auth/me', {
            headers: { Authorization: `Bearer ${old}` },
          }),
        )
      ).status,
    ).toBe(200);

    await del(old);

    const response = await me(
      new Request('http://localhost/api/auth/me', { headers: { Authorization: `Bearer ${old}` } }),
    );
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual(UNAUTHENTICATED);
  });

  it('a second delete with the old token is 401, not a second deletion', async () => {
    const old = await token('client-1');
    await del(old);
    calls.length = 0;

    const response = await del(old);

    expect(response.status).toBe(401);
    expect(calls).toEqual([]);
  });

  it('the login is refused: 401 for the old email, and for the new unusable one', async () => {
    await del(await token('client-1'));

    for (const email of ['client-1@test.tn', deletedEmail('client-1')]) {
      const response = await login(
        new Request('http://localhost/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password: 'Demo1234' }),
        }),
      );
      expect(response.status).toBe(401);
      expect((await response.json()).error.code).toBe('INVALID_CREDENTIALS');
    }
  });

  it('the login is refused for a deleted row even with the right password (second lock)', async () => {
    db.users[0].deletedAt = new Date();

    const response = await login(
      new Request('http://localhost/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'client-1@test.tn', password: 'Demo1234' }),
      }),
    );

    expect(response.status).toBe(401);
  });
});
