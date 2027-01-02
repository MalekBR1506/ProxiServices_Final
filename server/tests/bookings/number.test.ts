import { describe, expect, it, vi } from 'vitest';

import { bookingNumber, nextBookingNumber, tunisiaYear } from '@/lib/booking/number';

describe('bookingNumber', () => {
  it('is DPN, the year on two digits and the rank on six digits', () => {
    expect(bookingNumber(2026, 123)).toBe('DPN-26-000123');
    expect(bookingNumber(2026, 1)).toBe('DPN-26-000001');
    expect(bookingNumber(2027, 999_999)).toBe('DPN-27-999999');
  });

  it('keeps the two digits of the year when it starts with a zero or the rank grows', () => {
    expect(bookingNumber(2100, 5)).toBe('DPN-00-000005');
    expect(bookingNumber(2109, 5)).toBe('DPN-09-000005');
    expect(bookingNumber(2026, 1_234_567)).toBe('DPN-26-1234567');
  });
});

describe('tunisiaYear', () => {
  it('is the year of the moment in Tunisia time (UTC+1)', () => {
    expect(tunisiaYear(new Date('2026-06-15T10:00:00.000Z'))).toBe(2026);
    expect(tunisiaYear(new Date('2026-12-31T22:59:59.999Z'))).toBe(2026);
  });

  it('is already the next year at 23:00 UTC on 31 December', () => {
    expect(tunisiaYear(new Date('2026-12-31T23:00:00.000Z'))).toBe(2027);
    expect(tunisiaYear(new Date('2026-12-31T23:30:00.000Z'))).toBe(2027);
  });

  it('is the new year just after midnight UTC on 1 January', () => {
    expect(tunisiaYear(new Date('2027-01-01T00:30:00.000Z'))).toBe(2027);
  });
});

function fakeTx(lastSeq: number) {
  const calls: string[] = [];
  const values: unknown[][] = [];
  const tx = {
    $executeRaw: vi.fn(async (strings: TemplateStringsArray, ...args: unknown[]) => {
      calls.push(`write:${strings.join('?').replaceAll(/\s+/g, ' ').trim()}`);
      values.push(args);
      return 1;
    }),
    $queryRaw: vi.fn(async (strings: TemplateStringsArray, ...args: unknown[]) => {
      calls.push(`read:${strings.join('?').replaceAll(/\s+/g, ' ').trim()}`);
      values.push(args);
      return [{ lastSeq }];
    }),
  };
  return { tx, calls, values };
}

describe('nextBookingNumber', () => {
  it('raises the counter of the year, then reads it, and builds the number', async () => {
    const { tx, calls } = fakeTx(123);

    const number = await nextBookingNumber(tx as never, new Date('2026-12-06T10:00:00.000Z'));

    expect(number).toBe('DPN-26-000123');
    expect(calls).toHaveLength(2);
    expect(calls[0]).toContain('INSERT INTO booking_counters');
    expect(calls[0]).toContain('ON DUPLICATE KEY UPDATE lastSeq = lastSeq + 1');
    expect(calls[1]).toContain('SELECT lastSeq FROM booking_counters WHERE year = ?');
    expect(calls[0].startsWith('write:')).toBe(true);
    expect(calls[1].startsWith('read:')).toBe(true);
  });

  it('uses the year of the date in Tunisia time, for the counter and for the number', async () => {
    const { tx, values } = fakeTx(1);

    const number = await nextBookingNumber(tx as never, new Date('2026-12-31T23:30:00.000Z'));

    expect(number).toBe('DPN-27-000001');
    expect(values[0][0]).toBe(2027);
    expect(values[1][0]).toBe(2027);
  });

  it('reads the rank as a number, even when the database sends it as text or a big integer', async () => {
    const tx = {
      $executeRaw: vi.fn(async () => 1),
      $queryRaw: vi.fn(async () => [{ lastSeq: BigInt(42) }]),
    };
    expect(await nextBookingNumber(tx as never, new Date('2026-03-01T10:00:00.000Z'))).toBe(
      'DPN-26-000042',
    );
  });

  it('does not hide a database error', async () => {
    const tx = {
      $executeRaw: vi.fn(async () => {
        throw new Error('database is down');
      }),
      $queryRaw: vi.fn(),
    };
    await expect(nextBookingNumber(tx as never)).rejects.toThrow('database is down');
    expect(tx.$queryRaw).not.toHaveBeenCalled();
  });
});
