import type { Prisma } from '@/app/generated/prisma/client';

// The booking number (I34): "DPN-26-000123". DPN, the last two digits of the year the booking was made
// (Tunisia time, UTC+1) and the rank of the booking in that year on six digits. The same text is shown on
// the booking, the receipt and the reports, and is never translated. Written once, when the booking is
// created, and unique in the database.

const TUNISIA_OFFSET_MS = 60 * 60 * 1000;

// The year of a moment in Tunisia time: a booking made at 23:30 UTC on 31 December is already January.
export function tunisiaYear(date: Date): number {
  return new Date(date.getTime() + TUNISIA_OFFSET_MS).getUTCFullYear();
}

export function bookingNumber(year: number, rank: number): string {
  return `DPN-${String(year % 100).padStart(2, '0')}-${String(rank).padStart(6, '0')}`;
}

// The next number of the year of `now`. The counter row of the year is raised in the transaction of the
// booking: the row stays locked until it ends, so two bookings made at the same time get two numbers, and
// a booking that fails does not use one up.
export async function nextBookingNumber(
  tx: Pick<Prisma.TransactionClient, '$executeRaw' | '$queryRaw'>,
  now: Date = new Date(),
): Promise<string> {
  const year = tunisiaYear(now);
  await tx.$executeRaw`
    INSERT INTO booking_counters (year, lastSeq) VALUES (${year}, 1)
    ON DUPLICATE KEY UPDATE lastSeq = lastSeq + 1`;
  const rows = await tx.$queryRaw<{ lastSeq: number }[]>`
    SELECT lastSeq FROM booking_counters WHERE year = ${year}`;
  return bookingNumber(year, Number(rows[0].lastSeq));
}
