import { readdirSync, readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { DelayAnswer } from '@/app/generated/prisma/client';
import {
  bookingDelaySchema,
  bookingEstimateSchema,
  DELAY_ANSWERS,
  DELAY_MAX,
  DELAY_REASON_MAX,
  delayAnswerSchema,
  ESTIMATED_DURATION_MAX,
  TRAVEL_TIME_MAX,
} from '@/lib/validation/schedule';

import { createSampleBookings } from '../../prisma/data/sample-bookings';

// The schedule fields of a booking (R35, docs/database.md "Schedule fields"): the two migrations, the
// schema, the limits that M41 and I35 must use, and the seed. No database here; the real columns are
// checked by tests/integration/bookings/schedule-fields.test.ts.

const MIGRATIONS = new URL('../../prisma/migrations/', import.meta.url);
const folders = readdirSync(MIGRATIONS).filter((name) => /^\d{14}_/.test(name));
const sqlOf = (suffix: string) => {
  const folder = folders.find((name) => name.endsWith(suffix));
  if (!folder) throw new Error(`No migration ${suffix}`);
  return { folder, sql: readFileSync(new URL(`${folder}/migration.sql`, MIGRATIONS), 'utf8') };
};
// The SQL without its comments.
const statementsOf = (sql: string) =>
  sql
    .split('\n')
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n')
    .trim();

const estimate = sqlOf('_add_booking_schedule_estimate');
const delay = sqlOf('_add_booking_delay');

describe('the migrations of the schedule fields', () => {
  it('have dates of their own, the estimate first, after every older migration', () => {
    const dates = folders.map((name) => name.slice(0, 14));
    expect(new Set(dates).size).toBe(dates.length);
    expect(estimate.folder < delay.folder).toBe(true);
    const older = folders.filter((name) => name !== estimate.folder && name !== delay.folder);
    for (const name of older) expect(name < estimate.folder).toBe(true);
  });

  it('add two optional whole numbers to bookings, and nothing else', () => {
    expect(statementsOf(estimate.sql)).toBe(
      'ALTER TABLE `bookings` ADD COLUMN `estimatedDurationMin` INTEGER NULL,\n' +
        '    ADD COLUMN `travelTimeMin` INTEGER NULL;',
    );
  });

  it('add the delay: minutes, a reason of at most 200 characters and the answer, all optional', () => {
    expect(statementsOf(delay.sql)).toBe(
      "ALTER TABLE `bookings` ADD COLUMN `delayAnswer` ENUM('ACCEPTED', 'OTHER_TIME', 'CANCELLED') NULL,\n" +
        '    ADD COLUMN `delayMin` INTEGER NULL,\n' +
        '    ADD COLUMN `delayReason` VARCHAR(200) NULL;',
    );
  });

  it('remove and change nothing', () => {
    for (const { sql } of [estimate, delay]) {
      expect(statementsOf(sql)).not.toMatch(/\b(DROP|DELETE|UPDATE|MODIFY|RENAME|TRUNCATE)\b/i);
      expect(statementsOf(sql)).not.toMatch(/NOT NULL/);
    }
  });
});

describe('the schema', () => {
  const schema = readFileSync(new URL('../../prisma/schema.prisma', import.meta.url), 'utf8');
  const booking = schema.slice(schema.indexOf('model Booking {'));
  const bookingModel = booking.slice(0, booking.indexOf('\n}'));

  it('has the five optional columns on Booking', () => {
    expect(bookingModel).toMatch(/^\s+estimatedDurationMin\s+Int\?$/m);
    expect(bookingModel).toMatch(/^\s+travelTimeMin\s+Int\?$/m);
    expect(bookingModel).toMatch(/^\s+delayMin\s+Int\?$/m);
    expect(bookingModel).toMatch(/^\s+delayReason\s+String\?\s+@db\.VarChar\(200\)$/m);
    expect(bookingModel).toMatch(/^\s+delayAnswer\s+DelayAnswer\?$/m);
  });

  it('keeps the usual duration of a service that was already there', () => {
    const service = schema.slice(schema.indexOf('model Service {'));
    expect(service.slice(0, service.indexOf('\n}'))).toMatch(/^\s+durationMin\s+Int\?$/m);
  });

  it('has the same three answers as the limits of the routes', () => {
    expect(Object.values(DelayAnswer).sort()).toEqual([...DELAY_ANSWERS].sort());
  });
});

describe('the limits for M41 and I35', () => {
  it('accept the planning in whole minutes, and null to clear it', () => {
    expect(bookingEstimateSchema.parse({ estimatedDurationMin: 90, travelTimeMin: 0 })).toEqual({
      estimatedDurationMin: 90,
      travelTimeMin: 0,
    });
    expect(bookingEstimateSchema.parse({ estimatedDurationMin: null })).toEqual({
      estimatedDurationMin: null,
    });
    expect(bookingEstimateSchema.parse({})).toEqual({});
    expect(
      bookingEstimateSchema.safeParse({
        estimatedDurationMin: ESTIMATED_DURATION_MAX,
        travelTimeMin: TRAVEL_TIME_MAX,
      }).success,
    ).toBe(true);
  });

  it('refuse 0 minutes of work, a negative travel time, too much, a fraction or an unknown field', () => {
    for (const body of [
      { estimatedDurationMin: 0 },
      { estimatedDurationMin: ESTIMATED_DURATION_MAX + 1 },
      { estimatedDurationMin: 30.5 },
      { travelTimeMin: -1 },
      { travelTimeMin: TRAVEL_TIME_MAX + 1 },
      { travelTimeMin: '20' },
      { durationMin: 30 },
    ]) {
      expect(bookingEstimateSchema.safeParse(body).success).toBe(false);
    }
  });

  it('accept a delay with or without a reason; a blank reason is no reason', () => {
    expect(bookingDelaySchema.parse({ delayMin: 15, delayReason: '  Embouteillage  ' })).toEqual({
      delayMin: 15,
      delayReason: 'Embouteillage',
    });
    expect(bookingDelaySchema.parse({ delayMin: 15, delayReason: '   ' })).toEqual({
      delayMin: 15,
      delayReason: null,
    });
    expect(bookingDelaySchema.parse({ delayMin: DELAY_MAX })).toEqual({
      delayMin: DELAY_MAX,
      delayReason: null,
    });
  });

  it('refuse a delay without minutes, of 0 minutes, too long, or with a reason over 200 characters', () => {
    for (const body of [
      {},
      { delayMin: 0 },
      { delayMin: DELAY_MAX + 1 },
      { delayMin: 10, delayReason: 'a'.repeat(DELAY_REASON_MAX + 1) },
      { delayMin: 10, delayAnswer: 'ACCEPTED' },
    ]) {
      expect(bookingDelaySchema.safeParse(body).success).toBe(false);
    }
    expect(
      bookingDelaySchema.safeParse({ delayMin: 10, delayReason: 'é'.repeat(DELAY_REASON_MAX) })
        .success,
    ).toBe(true);
  });

  it('accept only the three answers of the client', () => {
    for (const answer of DELAY_ANSWERS) {
      expect(delayAnswerSchema.parse({ delayAnswer: answer })).toEqual({ delayAnswer: answer });
    }
    expect(delayAnswerSchema.safeParse({ delayAnswer: 'accepted' }).success).toBe(false);
    expect(delayAnswerSchema.safeParse({ delayAnswer: 'LATER' }).success).toBe(false);
  });
});

describe('the seed', () => {
  const plans = createSampleBookings(new Date('2027-01-02T10:00:00Z'));

  it('gives some bookings a planning and one a delay, within the limits', () => {
    const planned = plans.filter((plan) => plan.estimatedDurationMin !== null);
    expect(planned.length).toBeGreaterThan(0);
    for (const plan of plans) {
      expect(
        bookingEstimateSchema.safeParse({
          estimatedDurationMin: plan.estimatedDurationMin,
          travelTimeMin: plan.travelTimeMin,
        }).success,
      ).toBe(true);
    }

    const delayed = plans.filter((plan) => plan.delay !== null);
    expect(delayed.map((plan) => plan.id)).toEqual(['seed-booking-02']);
    for (const plan of delayed) {
      expect(
        bookingDelaySchema.safeParse({
          delayMin: plan.delay?.min,
          delayReason: plan.delay?.reason ?? undefined,
        }).success,
      ).toBe(true);
      expect(DELAY_ANSWERS).toContain(plan.delay?.answer);
    }
  });

  it('puts a delay only on a booking that is still to come and accepted', () => {
    for (const plan of plans.filter((item) => item.delay !== null)) {
      expect(plan.status).toBe('ACCEPTED');
    }
  });
});
