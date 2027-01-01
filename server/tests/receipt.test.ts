import { describe, expect, it, vi } from 'vitest';

import { receiptNumber, tunisYear, tunisYearStart } from '@/lib/booking/receipt';

vi.mock('@/lib/prisma', () => ({ prisma: {} }));

describe('the number of a receipt', () => {
  it('is DPN, the year and the rank on six digits', () => {
    expect(receiptNumber(2026, 123)).toBe('DPN-2026-000123');
    expect(receiptNumber(2027, 1)).toBe('DPN-2027-000001');
    expect(receiptNumber(2026, 1234567)).toBe('DPN-2026-1234567');
  });

  it('counts the year in Tunisia time (UTC+1)', () => {
    expect(tunisYear(new Date('2026-12-31T22:59:59Z'))).toBe(2026);
    expect(tunisYear(new Date('2026-12-31T23:00:00Z'))).toBe(2027);
    expect(tunisYear(new Date('2027-01-01T00:30:00Z'))).toBe(2027);
  });

  it('starts a year at 23:00 UTC the evening before', () => {
    expect(tunisYearStart(2027).toISOString()).toBe('2026-12-31T23:00:00.000Z');
  });
});
