import { describe, expect, it, vi } from 'vitest';

import {
  notifyDecision,
  notifyReportedPerson,
  respondentOf,
  responseDeadline,
  RESPONSE_WINDOW_HOURS,
} from '@/lib/reports/dispute-notifications';

// The pure parts of the case file: the 48 hours, who a report is about, and the two notifications.

const booking = { clientId: 'client-1', provider: { userId: 'provider-1' } };

function fakeDb() {
  const create = vi.fn<(args: unknown) => Promise<object>>(async () => ({}));
  // The user settings are read for the booking updates and the messages only: a report notification ignores them.
  const findUnique = vi.fn(async () => ({ notifyMessages: true, notifyBookingUpdates: true }));
  return { db: { notification: { create }, user: { findUnique } }, create };
}

describe('the response window', () => {
  it('is 48 hours from the creation of the report', () => {
    expect(RESPONSE_WINDOW_HOURS).toBe(48);
    expect(responseDeadline(new Date('2027-01-02T10:00:00.000Z')).toISOString()).toBe(
      '2027-01-04T10:00:00.000Z',
    );
  });
});

describe('the person a report is about', () => {
  it('is the other person of the booking than the author', () => {
    expect(respondentOf(booking, 'client-1')).toBe('provider-1');
    expect(respondentOf(booking, 'provider-1')).toBe('client-1');
  });
});

describe('notifyReportedPerson', () => {
  const report = {
    id: 'report-1',
    bookingId: 'booking-1',
    reporterId: 'client-1',
    createdAt: new Date('2027-01-02T10:00:00.000Z'),
  };

  it('tells the reported person only, with the deadline, a key and params', async () => {
    const { db, create } = fakeDb();

    await notifyReportedPerson(db, report, booking);

    expect(create).toHaveBeenCalledTimes(1);
    expect(create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: 'provider-1',
        type: 'REPORT_RECEIVED',
        data: {
          reportId: 'report-1',
          bookingId: 'booking-1',
          deadline: '2027-01-04T10:00:00.000Z',
          key: 'notifications.REPORT_RECEIVED',
          params: { hours: 48 },
        },
      }),
    });
  });

  it('tells the client when the provider made the report', async () => {
    const { db, create } = fakeDb();
    await notifyReportedPerson(db, { ...report, reporterId: 'provider-1' }, booking);
    expect(create).toHaveBeenCalledWith({
      data: expect.objectContaining({ userId: 'client-1' }),
    });
  });

  it('does not put what the reporter wrote in the notification', async () => {
    const { db, create } = fakeDb();
    await notifyReportedPerson(db, report, booking);
    expect(JSON.stringify(create.mock.calls)).not.toMatch(/description/i);
  });
});

describe('notifyDecision', () => {
  it.each(['NO_ACTION', 'WARNING', 'CREDIT', 'SUSPENSION'] as const)(
    'tells each person the %s outcome and the reason',
    async (outcome) => {
      const { db, create } = fakeDb();

      await notifyDecision(
        db,
        { id: 'report-1', bookingId: 'booking-1' },
        ['client-1', 'provider-1'],
        outcome,
        'Faute constatée',
      );

      expect(
        create.mock.calls.map(([args]) => (args as { data: { userId: string } }).data.userId),
      ).toEqual(['client-1', 'provider-1']);
      for (const [args] of create.mock.calls) {
        const { data } = args as { data: { type: string; body: string; data: unknown } };
        expect(data.type).toBe('REPORT_DECIDED');
        expect(data.body).toContain('Faute constatée');
        expect(data.data).toMatchObject({
          outcome,
          key: `notifications.REPORT_DECIDED_${outcome}`,
          params: { reason: 'Faute constatée' },
        });
      }
    },
  );
});
