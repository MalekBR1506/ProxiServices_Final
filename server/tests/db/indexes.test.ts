import { readdirSync, readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

// R32: the index added for a query that had none (docs/database.md, "Indexes"). The migration only
// creates the index, and the schema declares it, so `prisma migrate` would not see a difference.

const MIGRATIONS = new URL('../../prisma/migrations/', import.meta.url);
const folders = readdirSync(MIGRATIONS).filter((name) => /^\d{14}_/.test(name));
const folder = folders.find((name) => name.endsWith('_add_booking_created_at_index'));

const statements = (sql: string) =>
  sql
    .split('\n')
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n')
    .trim();

describe('the index of the bookings made in a week', () => {
  // The latest migration of develop and of every open PR when this one was written (#164).
  const LATEST_BEFORE = '20270101135040';

  it('has a migration with a date of its own, after every migration that existed before it', () => {
    expect(folder).toBeDefined();
    const dates = folders.map((name) => name.slice(0, 14));
    expect(new Set(dates).size).toBe(dates.length);
    expect((folder ?? '').slice(0, 14) > LATEST_BEFORE).toBe(true);
  });

  it('only creates the index on bookings.createdAt', () => {
    const sql = readFileSync(new URL(`${folder}/migration.sql`, MIGRATIONS), 'utf8');
    expect(statements(sql)).toBe(
      'CREATE INDEX `bookings_createdAt_idx` ON `bookings`(`createdAt`);',
    );
  });

  it('is declared on the Booking model, next to the indexes that were there', () => {
    const schema = readFileSync(new URL('../../prisma/schema.prisma', import.meta.url), 'utf8');
    const booking = schema.slice(schema.indexOf('model Booking {'));
    const model = booking.slice(0, booking.indexOf('\n}'));
    for (const index of ['[clientId]', '[providerId]', '[status]', '[createdAt]']) {
      expect(model).toContain(`@@index(${index})`);
    }
  });

  it('serves the query of the admin overview', () => {
    const stats = readFileSync(new URL('../../lib/admin/stats.ts', import.meta.url), 'utf8');
    expect(stats).toMatch(/booking\.count\(\{ where: \{ createdAt: \{ gte: .+, lt: .+ \} \} \}\)/);
  });
});
