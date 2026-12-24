import { describe, expect, it, vi } from 'vitest';

// No database: the module imports Prisma, which is replaced by an empty fake.
vi.mock('@/lib/prisma', () => ({ prisma: {} }));

import { toPublicUser } from '@/lib/auth/current-user';

describe('toPublicUser', () => {
  it('keeps exactly the seven safe fields, avatarUrl included, and nothing else', () => {
    const row = {
      id: 'user-1',
      name: 'Amine Gharbi',
      email: 'client@proxiservice.tn',
      phone: '+21622123456',
      role: 'CLIENT' as const,
      avatarUrl: null,
      createdAt: new Date('2026-12-01T10:00:00Z'),
      // Not part of the user object: they must never be copied into an answer.
      passwordHash: 'a-hash',
      deletedAt: null,
    };

    const user = toPublicUser(row);

    expect(Object.keys(user).sort()).toEqual([
      'avatarUrl',
      'createdAt',
      'email',
      'id',
      'name',
      'phone',
      'role',
    ]);
    expect(user.avatarUrl).toBeNull();
    expect(JSON.stringify(user)).not.toContain('a-hash');
  });
});
