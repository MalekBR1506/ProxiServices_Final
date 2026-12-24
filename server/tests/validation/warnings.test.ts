import { describe, expect, it } from 'vitest';

import { createWarningSchema, liftSuspensionSchema, userIdSchema } from '@/lib/validation/warnings';

describe('createWarningSchema', () => {
  const valid = { reportId: 'report-1', reason: 'NO_SHOW' };

  it('accepts a report and a reason, and defaults the severity to NORMAL', () => {
    expect(createWarningSchema.parse(valid)).toEqual({ ...valid, severity: 'NORMAL' });
  });

  it('accepts SERIOUS and a note, and trims the note', () => {
    expect(
      createWarningSchema.parse({
        ...valid,
        severity: 'SERIOUS',
        note: '  Menaces dans le chat  ',
      }),
    ).toEqual({ ...valid, severity: 'SERIOUS', note: 'Menaces dans le chat' });
  });

  it('refuses a missing report, a bad reason, a bad severity and a long note', () => {
    expect(createWarningSchema.safeParse({ reason: 'NO_SHOW' }).success).toBe(false);
    expect(createWarningSchema.safeParse({ ...valid, reason: 'LATE' }).success).toBe(false);
    expect(createWarningSchema.safeParse({ ...valid, severity: 'HIGH' }).success).toBe(false);
    expect(createWarningSchema.safeParse({ ...valid, note: 'x'.repeat(501) }).success).toBe(false);
  });

  it('ignores what the admin must not choose', () => {
    const parsed = createWarningSchema.parse({
      ...valid,
      adminId: 'x',
      userId: 'y',
      createdAt: 'z',
    });
    expect(Object.keys(parsed).sort()).toEqual(['reason', 'reportId', 'severity']);
  });
});

describe('userIdSchema and liftSuspensionSchema', () => {
  it('refuses an empty or absurdly long id', () => {
    expect(userIdSchema.safeParse('').success).toBe(false);
    expect(userIdSchema.safeParse('x'.repeat(65)).success).toBe(false);
    expect(userIdSchema.safeParse('abc').success).toBe(true);
  });

  it('takes an optional note of 500 characters at most', () => {
    expect(liftSuspensionSchema.safeParse({}).success).toBe(true);
    expect(liftSuspensionSchema.safeParse({ note: 'Appel du client' }).success).toBe(true);
    expect(liftSuspensionSchema.safeParse({ note: 'x'.repeat(501) }).success).toBe(false);
    expect(liftSuspensionSchema.safeParse(null).success).toBe(false);
  });
});
