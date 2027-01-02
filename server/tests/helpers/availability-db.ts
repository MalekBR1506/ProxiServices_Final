import type { Mock } from 'vitest';

// A fake of the Prisma queries that the free slots use (lib/booking/slots.ts), over in-memory rows. It
// understands only the filters that the code writes (equality, `in`, lt/lte/gt/gte), and it throws on a
// key it does not know, so a changed query is noticed. No database.
export type FakeState = {
  weekly: { providerId: string; weekday: number; startMinute: number; endMinute: number }[];
  timeOffs: { providerId: string; from: Date; to: Date }[];
  bookings: { providerId: string; scheduledAt: Date; status: string; createdAt?: Date }[];
  /** The ids of the providers that are listed (approved, with a service). */
  listed: string[];
};

export type FakePrisma = {
  weeklyAvailability: { findMany: Mock };
  timeOff: { findMany: Mock };
  booking: { findMany: Mock };
  providerProfile: { findFirst: Mock };
};

type Condition = Record<string, unknown>;

function matchesCondition(value: unknown, condition: unknown): boolean {
  if (condition === null || typeof condition !== 'object' || condition instanceof Date) {
    return value instanceof Date && condition instanceof Date
      ? value.getTime() === condition.getTime()
      : value === condition;
  }
  const c = condition as Condition;
  for (const [operator, expected] of Object.entries(c)) {
    const bad = () => {
      throw new Error(`the fake does not know the operator "${operator}"`);
    };
    const number = (x: unknown) => (x instanceof Date ? x.getTime() : (x as number));
    if (operator === 'in') {
      if (!(expected as unknown[]).includes(value)) return false;
    } else if (operator === 'lt') {
      if (!(number(value) < number(expected))) return false;
    } else if (operator === 'lte') {
      if (!(number(value) <= number(expected))) return false;
    } else if (operator === 'gt') {
      if (!(number(value) > number(expected))) return false;
    } else if (operator === 'gte') {
      if (!(number(value) >= number(expected))) return false;
    } else bad();
  }
  return true;
}

function filter<T extends Record<string, unknown>>(rows: T[], where: Condition): T[] {
  return rows.filter((row) =>
    Object.entries(where).every(([key, condition]) => {
      if (!(key in row)) throw new Error(`the fake does not know the field "${key}"`);
      return matchesCondition(row[key], condition);
    }),
  );
}

export function installFakePrisma(prisma: FakePrisma, state: FakeState): void {
  prisma.weeklyAvailability.findMany
    .mockReset()
    .mockImplementation(async ({ where }) => filter(state.weekly, where));
  prisma.timeOff.findMany
    .mockReset()
    .mockImplementation(async ({ where }) => filter(state.timeOffs, where));
  prisma.booking.findMany
    .mockReset()
    .mockImplementation(async ({ where }) => filter(state.bookings, where));
  // The public provider rule: approved with a service (lib/search/listed.ts).
  prisma.providerProfile.findFirst.mockReset().mockImplementation(async ({ where }) => {
    const isListedRule = where.status === 'APPROVED' && where.services?.some !== undefined;
    return isListedRule && state.listed.includes(where.id) ? { id: where.id } : null;
  });
}
