import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/prisma', () => ({ prisma: {} }));

import { buildTimeline } from '../../lib/admin/evidence';

const at = (day: number, hour = 9) => new Date(Date.UTC(2027, 0, day, hour));

const base = {
  createdAt: at(1),
  acceptedAt: null,
  startedAt: null,
  completedAt: null,
  updatedAt: at(1),
};

describe('buildTimeline', () => {
  it('starts with the request of the client', () => {
    expect(buildTimeline({ ...base, status: 'PENDING' })).toEqual([
      { status: 'PENDING', at: at(1), by: 'CLIENT' },
    ]);
  });

  it('lists each step with its date and who made it, in order', () => {
    const timeline = buildTimeline({
      ...base,
      status: 'COMPLETED',
      acceptedAt: at(2),
      startedAt: at(5),
      completedAt: at(5, 12),
      updatedAt: at(5, 12),
    });
    expect(timeline.map((entry) => [entry.status, entry.by])).toEqual([
      ['PENDING', 'CLIENT'],
      ['ACCEPTED', 'PROVIDER'],
      ['IN_PROGRESS', 'PROVIDER'],
      ['COMPLETED', 'PROVIDER'],
    ]);
  });

  it('dates a refusal by the provider', () => {
    const timeline = buildTimeline({ ...base, status: 'DECLINED', updatedAt: at(2) });
    expect(timeline.at(-1)).toEqual({ status: 'DECLINED', at: at(2), by: 'PROVIDER' });
  });

  it('does not say who cancelled: the data does not know', () => {
    const timeline = buildTimeline({
      ...base,
      status: 'CANCELLED',
      acceptedAt: at(2),
      updatedAt: at(4),
    });
    expect(timeline.at(-1)).toEqual({ status: 'CANCELLED', at: at(4), by: null });
    expect(timeline.map((entry) => entry.status)).toEqual(['PENDING', 'ACCEPTED', 'CANCELLED']);
  });
});
