import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GET as reportsRoute } from '@/app/api/admin/reports/route';
import { GET as listRoute } from '@/app/api/bookings/route';
import { signToken } from '@/lib/auth/session';
import { createBooking } from '@/lib/booking/create';
import { prisma } from '@/lib/prisma';

import { createUser, disconnectDb, resetDb } from '../../helpers/db';

// The booking number (docs/bookings.md, "Booking number") against the real test database: the counter
// that must never give the same number twice, the unique column, the search of the admin, and the SQL of
// the migration that numbers the existing bookings.

beforeEach(resetDb);
afterEach(() => vi.useRealTimers());
afterAll(async () => {
  await resetDb();
  await disconnectDb();
});

async function world() {
  const { user } = await createUser({ role: 'PROVIDER', name: 'Sami Trabelsi' });
  const profile = await prisma.providerProfile.create({
    data: {
      userId: user.id,
      bio: 'Plombier.',
      phone: '+21698765432',
      delegation: 'Ben Arous',
      status: 'APPROVED',
    },
  });
  const { user: client } = await createUser({ name: 'Leila Karoui' });
  return { profile, client };
}

// The slot of the n-th booking: every booking of a test is at its own time.
const slot = (index: number) =>
  new Date(Date.UTC(2027, 0, 5, 7 + Math.floor(index / 2), (index % 2) * 30));

function book(clientId: string, providerId: string, index: number) {
  return createBooking(clientId, {
    providerId,
    scheduledAt: slot(index),
    address: 'Rue de la République, Ben Arous',
    description: 'Fuite chauffe-eau. Vanne déjà fermée.',
  });
}

async function numberOf(result: Awaited<ReturnType<typeof book>>): Promise<string> {
  if (result.kind !== 'created') throw new Error(`not created: ${result.kind}`);
  return result.booking.number;
}

describe('the number given to a new booking (real database)', () => {
  it('counts 1, 2, 3 in the year of the booking', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-06T10:00:00.000Z') });
    const { profile, client } = await world();

    const numbers = [];
    for (let index = 0; index < 3; index += 1) {
      numbers.push(await numberOf(await book(client.id, profile.id, index)));
    }

    expect(numbers).toEqual(['DPN-26-000001', 'DPN-26-000002', 'DPN-26-000003']);
    expect(await prisma.bookingCounter.findUnique({ where: { year: 2026 } })).toEqual({
      year: 2026,
      lastSeq: 3,
    });
  });

  it('gives a different number to bookings made at the same moment, with no gap', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-06T10:00:00.000Z') });
    const { profile, client } = await world();

    const results = await Promise.all(
      Array.from({ length: 8 }, (_, index) => book(client.id, profile.id, index)),
    );
    const numbers = await Promise.all(results.map(numberOf));

    expect(new Set(numbers).size).toBe(8);
    expect([...numbers].sort()).toEqual(
      Array.from({ length: 8 }, (_, index) => `DPN-26-${String(index + 1).padStart(6, '0')}`),
    );
  });

  it('starts again at 1 in a new year, and the old year keeps its counter', async () => {
    const { profile, client } = await world();

    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-31T20:00:00.000Z') });
    await book(client.id, profile.id, 0);
    await book(client.id, profile.id, 1);

    // 23:30 UTC on 31 December is already 1 January in Tunisia.
    vi.setSystemTime(new Date('2026-12-31T23:30:00.000Z'));
    expect(await numberOf(await book(client.id, profile.id, 2))).toBe('DPN-27-000001');
    expect(await numberOf(await book(client.id, profile.id, 3))).toBe('DPN-27-000002');

    const counters = await prisma.bookingCounter.findMany({ orderBy: { year: 'asc' } });
    expect(counters).toEqual([
      { year: 2026, lastSeq: 2 },
      { year: 2027, lastSeq: 2 },
    ]);
  });

  it('does not use a number up when the slot is taken', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-06T10:00:00.000Z') });
    const { profile, client } = await world();
    expect(await numberOf(await book(client.id, profile.id, 0))).toBe('DPN-26-000001');

    expect((await book(client.id, profile.id, 0)).kind).toBe('slot-taken');

    expect(await numberOf(await book(client.id, profile.id, 1))).toBe('DPN-26-000002');
  });

  it('is shown by the list of the client', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-06T10:00:00.000Z') });
    const { profile, client } = await world();
    await book(client.id, profile.id, 0);
    const token = await signToken({ userId: client.id, role: 'CLIENT' });

    const response = await listRoute(
      new Request('http://localhost/api/bookings', {
        headers: { Authorization: `Bearer ${token}` },
      }),
    );

    expect((await response.json()).items[0].number).toBe('DPN-26-000001');
  });
});

describe('the number column (real database)', () => {
  it('refuses two bookings with the same number', async () => {
    const { profile, client } = await world();
    const data = {
      number: 'DPN-26-000001',
      clientId: client.id,
      providerId: profile.id,
      address: 'Rue de la République, Ben Arous',
      description: 'Fuite.',
    };
    await prisma.booking.create({ data: { ...data, scheduledAt: slot(0) } });

    await expect(
      prisma.booking.create({ data: { ...data, scheduledAt: slot(1) } }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });
});

describe('the search of the admin by booking number (real database)', () => {
  it('finds the reports of the bookings that match, whatever the case', async () => {
    const { profile, client } = await world();
    const { user: admin } = await createUser({ role: 'ADMIN' });
    const token = await signToken({ userId: admin.id, role: 'ADMIN' });
    for (const [index, number] of ['DPN-26-000007', 'DPN-26-000070', 'DPN-27-000007'].entries()) {
      const booking = await prisma.booking.create({
        data: {
          number,
          clientId: client.id,
          providerId: profile.id,
          scheduledAt: slot(index),
          address: 'Rue de la République, Ben Arous',
          description: 'Fuite.',
          status: 'ACCEPTED',
        },
      });
      await prisma.report.create({
        data: {
          reporterId: client.id,
          bookingId: booking.id,
          reason: 'NO_SHOW',
          description: 'Le prestataire ne vient pas.',
        },
      });
    }
    const search = async (q: string) => {
      const response = await reportsRoute(
        new Request(`http://localhost/api/admin/reports?q=${encodeURIComponent(q)}`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
      );
      return ((await response.json()).items as { booking: { number: string } }[])
        .map((item) => item.booking.number)
        .sort();
    };

    expect(await search('dpn-26-000007')).toEqual(['DPN-26-000007']);
    expect(await search('000007')).toEqual(['DPN-26-000007', 'DPN-27-000007']);
    expect(await search('26-0000')).toEqual(['DPN-26-000007', 'DPN-26-000070']);
    expect(await search('DPN-99')).toEqual([]);
    // "_" is no wildcard of one character: it is dropped, so this looks for "DPN-26-00007" (a part of
    // ...000070 only), not for "DPN-26-00x007".
    expect(await search('DPN-26-00_007')).toEqual(['DPN-26-000070']);
    expect(await search('DPN-26-0_0007')).toEqual(['DPN-26-000070']);
    // "%" alone is dropped too: no search.
    expect(await search('%')).toHaveLength(3);
  });
});

describe('the migration that numbers the existing bookings', () => {
  // The statements of the real migration file, run on two scratch tables with the same columns, so a
  // change of the SQL is caught here.
  const sql = readFileSync(
    join(process.cwd(), 'prisma/migrations/20261231100000_add_booking_number/migration.sql'),
    'utf8',
  );
  const statements = sql
    .split(';')
    .map((part) =>
      part
        .split('\n')
        .filter((line) => !line.trim().startsWith('--'))
        .join('\n')
        .trim(),
    )
    .filter(Boolean);
  const backfill = statements.find((statement) => statement.startsWith('UPDATE `bookings`'));
  const counters = statements.find((statement) =>
    statement.startsWith('INSERT INTO `booking_counters`'),
  );
  const onScratch = (statement: string) =>
    statement
      .replaceAll('`bookings`', '`scratch_bookings`')
      .replaceAll('`booking_counters`', '`scratch_counters`');

  beforeEach(async () => {
    await prisma.$executeRawUnsafe('DROP TABLE IF EXISTS scratch_bookings');
    await prisma.$executeRawUnsafe('DROP TABLE IF EXISTS scratch_counters');
    await prisma.$executeRawUnsafe(
      'CREATE TABLE scratch_bookings (id VARCHAR(191) NOT NULL PRIMARY KEY, createdAt DATETIME(3) NOT NULL, number VARCHAR(16) NULL)',
    );
    await prisma.$executeRawUnsafe(
      'CREATE TABLE scratch_counters (year INTEGER NOT NULL PRIMARY KEY, lastSeq INTEGER NOT NULL)',
    );
  });
  afterEach(async () => {
    await prisma.$executeRawUnsafe('DROP TABLE IF EXISTS scratch_bookings');
    await prisma.$executeRawUnsafe('DROP TABLE IF EXISTS scratch_counters');
  });

  it('finds the two statements in the migration', () => {
    expect(backfill).toBeDefined();
    expect(counters).toBeDefined();
  });

  it('numbers the old bookings by creation date inside each year, in Tunisia time', async () => {
    const rows: [string, string][] = [
      ['b-c', '2026-03-01 10:00:00.000'],
      ['b-a', '2026-01-10 08:00:00.000'],
      ['b-b', '2026-01-10 08:00:00.000'],
      // 23:30 UTC on 31 December: already 2027 in Tunisia.
      ['b-d', '2026-12-31 23:30:00.000'],
      ['b-e', '2027-02-02 09:00:00.000'],
    ];
    for (const [id, createdAt] of rows) {
      await prisma.$executeRawUnsafe(
        'INSERT INTO scratch_bookings (id, createdAt) VALUES (?, ?)',
        id,
        createdAt,
      );
    }

    await prisma.$executeRawUnsafe(onScratch(backfill!));
    await prisma.$executeRawUnsafe(onScratch(counters!));

    const numbers = await prisma.$queryRawUnsafe<{ id: string; number: string }[]>(
      'SELECT id, number FROM scratch_bookings ORDER BY id',
    );
    expect(Object.fromEntries(numbers.map((row) => [row.id, row.number]))).toEqual({
      // Same date: the id breaks the tie.
      'b-a': 'DPN-26-000001',
      'b-b': 'DPN-26-000002',
      'b-c': 'DPN-26-000003',
      'b-d': 'DPN-27-000001',
      'b-e': 'DPN-27-000002',
    });
    expect(new Set(numbers.map((row) => row.number)).size).toBe(5);

    const years = await prisma.$queryRawUnsafe<{ year: number; lastSeq: number }[]>(
      'SELECT year, lastSeq FROM scratch_counters ORDER BY year',
    );
    expect(years.map((row) => [Number(row.year), Number(row.lastSeq)])).toEqual([
      [2026, 3],
      [2027, 2],
    ]);
  });

  it('does nothing when there is no booking', async () => {
    await prisma.$executeRawUnsafe(onScratch(backfill!));
    await prisma.$executeRawUnsafe(onScratch(counters!));

    expect(await prisma.$queryRawUnsafe('SELECT * FROM scratch_counters')).toEqual([]);
  });
});
