import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  clientBadgesFor,
  loadClientFacts,
  loadProviderFacts,
  providerBadgesFor,
} from '@/lib/badges/batch';
import { windowStart } from '@/lib/badges/rules';

// lib/badges/batch.ts: the badges of MANY providers or clients in a fixed number of grouped queries
// (3 for providers, 5 for clients), never one per id, and the filters those queries use. No database:
// every Prisma call is a fake whose answer the test sets.

const prismaMock = vi.hoisted(() => ({
  providerProfile: { findMany: vi.fn() },
  booking: { groupBy: vi.fn(), findMany: vi.fn() },
  user: { findMany: vi.fn() },
  review: { groupBy: vi.fn() },
  report: { findMany: vi.fn() },
}));
vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }));

const NOW = new Date('2026-12-22T12:00:00Z');
const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;
const ago = (ms: number) => new Date(NOW.getTime() - ms);

const allCalls = () =>
  [
    prismaMock.providerProfile.findMany,
    prismaMock.booking.groupBy,
    prismaMock.booking.findMany,
    prismaMock.user.findMany,
    prismaMock.review.groupBy,
    prismaMock.report.findMany,
  ].reduce((sum, fake) => sum + fake.mock.calls.length, 0);

beforeEach(() => {
  for (const table of Object.values(prismaMock)) {
    for (const fake of Object.values(table)) fake.mockReset().mockResolvedValue([]);
  }
});

describe('providers', () => {
  it('reads nothing for an empty list', async () => {
    expect(await providerBadgesFor([], NOW)).toEqual(new Map());
    expect(allCalls()).toBe(0);
  });

  it('uses 3 queries for 20 providers, as for 1', async () => {
    const ids = Array.from({ length: 20 }, (_, index) => `p-${index}`);
    prismaMock.providerProfile.findMany.mockResolvedValue(
      ids.map((id) => ({ id, status: 'APPROVED', ratingAvg: 0, ratingCount: 0 })),
    );

    const badges = await providerBadgesFor(ids, NOW);

    expect(allCalls()).toBe(3);
    expect(badges.size).toBe(20);
    const where = { providerId: { in: ids } };
    expect(prismaMock.booking.groupBy.mock.calls[0][0]).toMatchObject({
      by: ['providerId', 'status'],
      where,
    });
    expect(prismaMock.booking.findMany.mock.calls[0][0].where).toEqual({
      ...where,
      createdAt: { gte: windowStart(NOW) },
    });
  });

  it('asks once for an id given twice', async () => {
    await loadProviderFacts(['p-1', 'p-1'], NOW);
    expect(prismaMock.providerProfile.findMany.mock.calls[0][0].where).toEqual({
      id: { in: ['p-1'] },
    });
  });

  it('puts each count and request with its own provider', async () => {
    prismaMock.providerProfile.findMany.mockResolvedValue([
      { id: 'busy', status: 'APPROVED', ratingAvg: 4.9, ratingCount: 30 },
      { id: 'fresh', status: 'APPROVED', ratingAvg: 0, ratingCount: 0 },
    ]);
    prismaMock.booking.groupBy.mockResolvedValue([
      { providerId: 'busy', status: 'COMPLETED', _count: { _all: 60 } },
      { providerId: 'busy', status: 'DECLINED', _count: { _all: 2 } },
      { providerId: 'fresh', status: 'PENDING', _count: { _all: 1 } },
    ]);
    const request = (providerId: string, minutes: number) => {
      const createdAt = ago(DAY);
      return {
        providerId,
        createdAt,
        status: 'COMPLETED',
        acceptedAt: new Date(createdAt.getTime() + minutes * MINUTE),
        updatedAt: createdAt,
      };
    };
    prismaMock.booking.findMany.mockResolvedValue([
      ...Array.from({ length: 6 }, () => request('busy', 8)),
      {
        providerId: 'fresh',
        createdAt: ago(DAY),
        status: 'PENDING',
        acceptedAt: null,
        updatedAt: ago(DAY),
      },
    ]);

    const facts = await loadProviderFacts(['busy', 'fresh', 'unknown'], NOW);

    expect(facts.get('busy')).toMatchObject({ totalRequests: 62, completedJobs: 60 });
    expect(facts.get('busy')?.recentRequests).toHaveLength(6);
    expect(facts.get('fresh')).toMatchObject({ totalRequests: 1, completedJobs: 0 });
    expect(facts.has('unknown')).toBe(false);

    const badges = await providerBadgesFor(['busy', 'fresh'], NOW);
    expect(badges.get('busy')).toEqual([
      { id: 'VERIFIED' },
      { id: 'TOP_RATED' },
      { id: 'FAST_REPLY' },
      { id: 'RELIABLE' },
      { id: 'JOBS_50' },
    ]);
    expect(badges.get('fresh')).toEqual([{ id: 'VERIFIED' }, { id: 'NEW' }]);
  });
});

describe('clients', () => {
  it('reads nothing for an empty list', async () => {
    expect(await clientBadgesFor([], NOW)).toEqual(new Map());
    expect(allCalls()).toBe(0);
  });

  it('uses 5 queries for 20 clients, as for 1', async () => {
    const ids = Array.from({ length: 20 }, (_, index) => `c-${index}`);
    prismaMock.user.findMany.mockResolvedValue(ids.map((id) => ({ id, createdAt: NOW })));

    const badges = await clientBadgesFor(ids, NOW);

    expect(allCalls()).toBe(5);
    expect(badges.size).toBe(20);
  });

  it('counts only the cancellations of the window, not those of a provider who deleted their account', async () => {
    await loadClientFacts(['c-1'], NOW);
    expect(prismaMock.booking.findMany.mock.calls[0][0].where).toEqual({
      clientId: { in: ['c-1'] },
      status: 'CANCELLED',
      updatedAt: { gte: windowStart(NOW) },
      provider: { user: { deletedAt: null } },
    });
  });

  it('counts only the no-show reports of the window that an admin did not reject', async () => {
    await loadClientFacts(['c-1'], NOW);
    expect(prismaMock.report.findMany.mock.calls[0][0].where).toEqual({
      reason: 'NO_SHOW',
      status: { not: 'REJECTED' },
      createdAt: { gte: windowStart(NOW) },
      booking: { clientId: { in: ['c-1'] } },
    });
  });

  it('puts the facts with their own client, and keeps only the reports made by the provider', async () => {
    prismaMock.user.findMany.mockResolvedValue([
      { id: 'loyal', createdAt: new Date('2025-06-01T10:00:00Z') },
      { id: 'late', createdAt: new Date('2026-03-01T10:00:00Z') },
    ]);
    prismaMock.review.groupBy.mockResolvedValue([{ clientId: 'loyal', _count: { _all: 10 } }]);
    prismaMock.booking.groupBy.mockResolvedValue([
      { clientId: 'loyal', providerId: 'p-1', _count: { _all: 5 } },
      { clientId: 'loyal', providerId: 'p-2', _count: { _all: 2 } },
      { clientId: 'late', providerId: 'p-1', _count: { _all: 1 } },
    ]);
    prismaMock.booking.findMany.mockResolvedValue([
      { clientId: 'late', scheduledAt: ago(DAY - 60 * MINUTE), updatedAt: ago(DAY) },
    ]);
    prismaMock.report.findMany.mockResolvedValue([
      // The client reported that the provider did not come: not about the client.
      { createdAt: ago(DAY), reporterId: 'loyal', booking: { clientId: 'loyal' } },
    ]);

    const facts = await loadClientFacts(['loyal', 'late'], NOW);

    expect(facts.get('loyal')).toMatchObject({
      reviewsWritten: 10,
      completedBookings: 7,
      mostWithOneProvider: 5,
      noShowReports: [],
    });
    expect(facts.get('late')).toMatchObject({ reviewsWritten: 0, completedBookings: 1 });
    expect(facts.get('late')?.cancellations).toHaveLength(1);

    const badges = await clientBadgesFor(['loyal', 'late'], NOW);
    expect(badges.get('loyal')).toEqual([
      { id: 'RELIABLE_CLIENT' },
      { id: 'HELPFUL_REVIEWS' },
      { id: 'LOYAL' },
      { id: 'MEMBER_SINCE', year: 2025 },
    ]);
    expect(badges.get('late')).toEqual([{ id: 'MEMBER_SINCE', year: 2026 }]);
  });

  it('a no-show report made by the provider takes "Client fiable" away', async () => {
    prismaMock.user.findMany.mockResolvedValue([{ id: 'c-1', createdAt: NOW }]);
    prismaMock.booking.groupBy.mockResolvedValue([
      { clientId: 'c-1', providerId: 'p-1', _count: { _all: 3 } },
    ]);
    prismaMock.report.findMany.mockResolvedValue([
      { createdAt: ago(DAY), reporterId: 'provider-user-1', booking: { clientId: 'c-1' } },
    ]);

    const badges = await clientBadgesFor(['c-1'], NOW);

    expect(badges.get('c-1')?.map((badge) => badge.id)).not.toContain('RELIABLE_CLIENT');
  });
});
