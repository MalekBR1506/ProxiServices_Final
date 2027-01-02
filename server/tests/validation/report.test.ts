import { describe, expect, it } from 'vitest';

import {
  adminReportsQuerySchema,
  createReportSchema,
  MAX_LIMIT,
  DESCRIPTION_MAX,
  DESCRIPTION_MIN,
  NOTE_MAX,
  reportIdSchema,
  reportStatusSchema,
} from '@/lib/validation/report';

const valid = {
  bookingId: 'booking-1',
  reason: 'NO_SHOW',
  description: 'The provider never came.',
};

function fieldsOf(result: {
  success: boolean;
  error?: { issues: { path: PropertyKey[]; message: string }[] };
}) {
  return Object.fromEntries(
    (result.error?.issues ?? []).map((issue) => [issue.path.join('.'), issue.message]),
  );
}

describe('createReportSchema', () => {
  it('accepts a booking, a reason and a message', () => {
    expect(createReportSchema.safeParse(valid).success).toBe(true);
  });

  it('accepts each of the four reasons', () => {
    for (const reason of ['NO_SHOW', 'QUALITY', 'PRICE', 'OTHER']) {
      expect(createReportSchema.safeParse({ ...valid, reason }).success, reason).toBe(true);
    }
  });

  it('refuses a reason that does not exist, in any case', () => {
    for (const reason of ['no_show', 'LATE', '', 5, null]) {
      expect(createReportSchema.safeParse({ ...valid, reason }).success, String(reason)).toBe(
        false,
      );
    }
  });

  it('says Required for a missing field', () => {
    const fields = fieldsOf(createReportSchema.safeParse({}));

    expect(fields).toEqual({ bookingId: 'Required', reason: 'Required', description: 'Required' });
  });

  it('trims the message and counts it after the trim', () => {
    const padded = createReportSchema.safeParse({
      ...valid,
      description: `   ${'a'.repeat(DESCRIPTION_MIN)}   `,
    });
    expect(padded.success && padded.data.description).toBe('a'.repeat(DESCRIPTION_MIN));

    const tooShort = createReportSchema.safeParse({
      ...valid,
      description: `   ${'a'.repeat(DESCRIPTION_MIN - 1)}   `,
    });
    expect(fieldsOf(tooShort).description).toMatch(/at least/);
  });

  it('accepts a message of exactly the maximum and refuses one more character', () => {
    expect(
      createReportSchema.safeParse({ ...valid, description: 'a'.repeat(DESCRIPTION_MAX) }).success,
    ).toBe(true);
    const tooLong = createReportSchema.safeParse({
      ...valid,
      description: 'a'.repeat(DESCRIPTION_MAX + 1),
    });
    expect(fieldsOf(tooLong).description).toMatch(/at most/);
  });

  it('refuses a booking id that is empty, too long or not a string', () => {
    for (const bookingId of ['', 'x'.repeat(65), 12, null]) {
      expect(createReportSchema.safeParse({ ...valid, bookingId }).success, String(bookingId)).toBe(
        false,
      );
    }
  });

  it('ignores the fields it does not know (status, reporterId, id)', () => {
    const result = createReportSchema.safeParse({
      ...valid,
      status: 'RESOLVED',
      reporterId: 'someone-else',
      id: 'x',
    });

    expect(result.success && Object.keys(result.data).sort()).toEqual([
      'bookingId',
      'description',
      'reason',
    ]);
  });
});

describe('reportStatusSchema', () => {
  it('accepts IN_REVIEW, RESOLVED and REJECTED', () => {
    for (const status of ['IN_REVIEW', 'RESOLVED', 'REJECTED']) {
      expect(reportStatusSchema.safeParse({ status }).success, status).toBe(true);
    }
  });

  it('refuses OPEN: a report never goes back to it', () => {
    expect(fieldsOf(reportStatusSchema.safeParse({ status: 'OPEN' })).status).toMatch(/IN_REVIEW/);
  });

  it('refuses a missing or unknown status', () => {
    expect(fieldsOf(reportStatusSchema.safeParse({})).status).toBe('Required');
    expect(reportStatusSchema.safeParse({ status: 'DONE' }).success).toBe(false);
    expect(reportStatusSchema.safeParse({ status: 'resolved' }).success).toBe(false);
  });

  it('keeps an optional note, trimmed, up to the maximum', () => {
    const noted = reportStatusSchema.safeParse({ status: 'RESOLVED', adminNote: '  refunded  ' });
    expect(noted.success && noted.data.adminNote).toBe('refunded');
    expect(
      reportStatusSchema.safeParse({ status: 'RESOLVED', adminNote: 'a'.repeat(NOTE_MAX) }).success,
    ).toBe(true);
    expect(
      reportStatusSchema.safeParse({ status: 'RESOLVED', adminNote: 'a'.repeat(NOTE_MAX + 1) })
        .success,
    ).toBe(false);
    expect(reportStatusSchema.safeParse({ status: 'RESOLVED', adminNote: 5 }).success).toBe(false);
  });
});

describe('adminReportsQuerySchema', () => {
  it('accepts no parameter at all', () => {
    expect(adminReportsQuerySchema.safeParse({}).success).toBe(true);
  });

  it('turns page and limit into numbers', () => {
    const result = adminReportsQuerySchema.safeParse({ page: '2', limit: '10', status: 'OPEN' });

    expect(result.success && result.data).toEqual({ page: 2, limit: 10, status: 'OPEN' });
  });

  it('refuses a limit above the maximum, and anything that is not a whole number of 1 or more', () => {
    expect(adminReportsQuerySchema.safeParse({ limit: String(MAX_LIMIT) }).success).toBe(true);
    for (const limit of [String(MAX_LIMIT + 1), '0', '-1', '1.5', 'abc', '']) {
      expect(adminReportsQuerySchema.safeParse({ limit }).success, limit).toBe(false);
    }
    expect(adminReportsQuerySchema.safeParse({ page: '0' }).success).toBe(false);
  });

  it('trims the search, and an empty search is no search', () => {
    const parse = (q: string) => {
      const result = adminReportsQuerySchema.safeParse({ q });
      return result.success ? result.data.q : 'refused';
    };
    expect(parse('  DPN-26-000123 ')).toBe('DPN-26-000123');
    expect(parse('')).toBeUndefined();
    expect(parse('   ')).toBeUndefined();
    expect(parse('1'.repeat(16))).toBe('1'.repeat(16));
    // Only what a booking number is made of is kept: no wildcard of the database gets through.
    expect(parse('dpn 26_%0001')).toBe('dpn260001');
    expect(parse('%')).toBeUndefined();
    expect(parse('_%_')).toBeUndefined();
    expect(parse('1'.repeat(17))).toBe('refused');
  });

  it('refuses a status that does not exist', () => {
    expect(adminReportsQuerySchema.safeParse({ status: 'DONE' }).success).toBe(false);
    expect(adminReportsQuerySchema.safeParse({ status: 'open' }).success).toBe(false);
  });
});

describe('reportIdSchema', () => {
  it('accepts an id and refuses an empty or absurdly long one', () => {
    expect(reportIdSchema.safeParse('report-1').success).toBe(true);
    expect(reportIdSchema.safeParse('').success).toBe(false);
    expect(reportIdSchema.safeParse('x'.repeat(65)).success).toBe(false);
  });
});

describe('reportStatusSchema: a note of only spaces', () => {
  it('counts as no note, so the previous one is kept', () => {
    expect(
      reportStatusSchema.parse({ status: 'RESOLVED', adminNote: '   ' }).adminNote,
    ).toBeUndefined();
  });
});
