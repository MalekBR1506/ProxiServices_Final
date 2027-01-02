import {
  diffReminders,
  EVENING_HOUR,
  isRemindable,
  MAX_REMINDERS,
  planReminders,
  reminderDates,
  reminderIdentifier,
  visitTime,
  type ReminderBooking,
  type ReminderTexts,
} from '@/lib/reminders';

// Local-time dates (the plan uses the time of the phone), so the tests do not depend on the time zone.
const at = (day: number, hours: number, minutes = 0) => new Date(2026, 11, day, hours, minutes);
const t: ReminderTexts = (key, { time, who }) => `${key}|${time}|${who}`;

const booking = (extra: Partial<ReminderBooking> = {}): ReminderBooking => ({
  id: 'b1',
  status: 'ACCEPTED',
  scheduledAt: at(24, 10, 30).toISOString(),
  provider: { name: 'Sami' },
  client: { name: 'Leila' },
  ...extra,
});

const plan = (
  bookings: ReminderBooking[],
  now = at(22, 9),
  role: 'CLIENT' | 'PROVIDER' = 'CLIENT',
) => planReminders({ bookings, role, now, t });

describe('reminderDates', () => {
  it('is 20:00 the evening before and one hour before the visit', () => {
    const { evening, hour } = reminderDates(at(24, 10, 30));

    expect(evening.getTime()).toBe(at(23, EVENING_HOUR).getTime());
    expect(hour.getTime()).toBe(at(24, 9, 30).getTime());
  });

  it('keeps the evening of the day before for an early visit', () => {
    expect(reminderDates(at(24, 7)).evening.getTime()).toBe(at(23, 20).getTime());
  });

  it('goes to the last day of the previous month', () => {
    const { evening } = reminderDates(new Date(2027, 0, 1, 9));

    expect(evening.getTime()).toBe(new Date(2026, 11, 31, 20).getTime());
  });
});

describe('planReminders', () => {
  it('plans both reminders for an accepted booking in the future', () => {
    const planned = plan([booking()]);

    expect(planned.map(({ kind }) => kind)).toEqual(['evening', 'hour']);
    expect(planned[0].at.getTime()).toBe(at(23, 20).getTime());
    expect(planned[1].at.getTime()).toBe(at(24, 9, 30).getTime());
  });

  it('only plans accepted bookings', () => {
    for (const status of [
      'PENDING',
      'IN_PROGRESS',
      'COMPLETED',
      'DECLINED',
      'CANCELLED',
    ] as const) {
      expect(plan([booking({ status })])).toEqual([]);
    }
    expect(isRemindable('ACCEPTED')).toBe(true);
  });

  it('never plans a reminder in the past', () => {
    // Booked at 21:00 for 09:00 the next day: the 20:00 reminder is gone, the 08:00 one stays.
    const planned = plan([booking({ scheduledAt: at(23, 9).toISOString() })], at(22, 21));

    expect(planned.map(({ kind }) => kind)).toEqual(['hour']);
  });

  it('plans nothing when the visit is in less than an hour', () => {
    expect(plan([booking({ scheduledAt: at(22, 9, 30).toISOString() })], at(22, 9))).toEqual([]);
  });

  it('plans nothing for a visit that is over', () => {
    expect(plan([booking({ scheduledAt: at(20, 10).toISOString() })])).toEqual([]);
  });

  it('needs at least a short lead: a reminder in a few seconds is dropped', () => {
    const now = new Date(reminderDates(at(24, 10, 30)).hour.getTime() - 5_000);

    expect(plan([booking()], now).map(({ kind }) => kind)).toEqual([]);
  });

  it('ignores a booking with a date that is not a date', () => {
    expect(plan([booking({ scheduledAt: 'soon' })])).toEqual([]);
  });

  it('names the provider to a client and the client to a provider', () => {
    expect(plan([booking()], at(22, 9), 'CLIENT')[0].body).toContain('|Sami');
    expect(plan([booking()], at(22, 9), 'PROVIDER')[0].body).toContain('|Leila');
  });

  it('uses the text without a name when the person has none', () => {
    const planned = plan([booking({ provider: null })]);

    expect(planned[0].body).toBe('reminders.evening.bodyAlone|10:30|');
    expect(planned[0].title).toBe('reminders.evening.title|10:30|');
  });

  it('gives the time of the visit in the text', () => {
    expect(plan([booking()])[0].body).toContain('10:30');
    expect(visitTime(at(24, 7, 5))).toBe('07:05');
  });

  it('puts the soonest first and keeps at most MAX_REMINDERS', () => {
    const many = Array.from({ length: 40 }, (_, index) =>
      booking({ id: `b${index}`, scheduledAt: new Date(2027, 0, 5 + index, 10).toISOString() }),
    );
    const planned = plan(many);

    expect(planned).toHaveLength(MAX_REMINDERS);
    const times = planned.map(({ at: date }) => date.getTime());
    expect(times).toEqual([...times].sort((a, b) => a - b));
  });
});

describe('reminderIdentifier', () => {
  it('holds the booking, the kind and the minute of the visit', () => {
    expect(reminderIdentifier('b1', 'hour', new Date(120_000))).toBe('reminder|b1|hour|2');
  });

  it('changes when the booking is moved', () => {
    const before = reminderIdentifier('b1', 'hour', at(24, 10));
    const after = reminderIdentifier('b1', 'hour', at(24, 11));

    expect(after).not.toBe(before);
  });
});

describe('diffReminders', () => {
  const planned = plan([booking()]);

  it('schedules everything on a phone that has nothing', () => {
    expect(diffReminders(planned, [])).toEqual({ toCancel: [], toSchedule: planned });
  });

  it('does nothing when the phone already has the plan', () => {
    const ids = planned.map(({ identifier }) => identifier);

    expect(diffReminders(planned, ids)).toEqual({ toCancel: [], toSchedule: [] });
  });

  it('cancels the reminders of a cancelled booking', () => {
    const ids = planned.map(({ identifier }) => identifier);

    expect(diffReminders([], ids)).toEqual({ toCancel: ids, toSchedule: [] });
  });

  it('moves the reminders of a booking whose time changed', () => {
    const old = planned.map(({ identifier }) => identifier);
    const moved = plan([booking({ scheduledAt: at(24, 15).toISOString() })]);

    const result = diffReminders(moved, old);

    expect(result.toCancel).toEqual(old);
    expect(result.toSchedule).toEqual(moved);
  });

  it('never cancels a notification that is not a reminder', () => {
    expect(diffReminders([], ['some-other-notification'])).toEqual({
      toCancel: [],
      toSchedule: [],
    });
  });
});
