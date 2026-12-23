import type { Role } from '@/app/generated/prisma/client';
import { prisma } from '@/lib/prisma';

import { ownBookings } from './access';

// The receipt of a finished job (M36; docs/api-contract.md, "Receipt of a finished job"). It is built
// from the booking when it is asked: nothing is stored, so it can not disagree with the booking.

export type ReceiptObject = {
  // DPN-2026-000123: the year of the job (Tunisia time) and the rank of the job among the jobs finished
  // that year. The rank only counts jobs finished BEFORE this one, so the number never changes.
  number: string;
  // When the job was completed.
  issuedAt: string;
  // When the visit was planned.
  visitAt: string;
  client: { name: string };
  provider: { name: string };
  trade: { fr: string; ar: string; en: string } | null;
  // The delegation of the provider, never the address of the client.
  area: { delegation: string };
  services: { title: string }[];
  // The estimate the client confirmed, or null (no estimate, a booking before M35).
  estimate: { minMillimes: number; maxMillimes: number | null } | null;
  finalPriceMillimes: number | null;
  finalPriceReason: string | null;
};

export type ReceiptResult =
  { kind: 'ok'; receipt: ReceiptObject } | { kind: 'not-found' } | { kind: 'not-finished' };

const TUNIS = 'Africa/Tunis';

// The year of a moment, in Tunisia (UTC+1, no summer time): a job done at 23:30 UTC on 31 December is
// already in the next year there.
export function tunisYear(date: Date): number {
  return Number(
    new Intl.DateTimeFormat('en-US', { year: 'numeric', timeZone: TUNIS }).format(date),
  );
}

// The first moment of a year in Tunisia: 1 January 00:00 there is 31 December 23:00 UTC.
export function tunisYearStart(year: number): Date {
  return new Date(Date.UTC(year, 0, 1, -1));
}

export function receiptNumber(year: number, rank: number): string {
  return `DPN-${year}-${String(rank).padStart(6, '0')}`;
}

const select = {
  id: true,
  status: true,
  scheduledAt: true,
  completedAt: true,
  finalPriceMillimes: true,
  finalPriceReason: true,
  estimateStatus: true,
  estimatedPriceMinMillimes: true,
  estimatedPriceMaxMillimes: true,
  client: { select: { name: true } },
  provider: {
    select: {
      delegation: true,
      user: { select: { name: true } },
      categories: { select: { nameFr: true, nameAr: true, nameEn: true }, take: 1 },
    },
  },
  service: {
    select: {
      title: true,
      category: { select: { nameFr: true, nameAr: true, nameEn: true } },
    },
  },
} as const;

// Only the client and the provider of the booking, and only once it is COMPLETED. Somebody else gets
// "not found", like for a booking that does not exist.
export async function getReceipt(
  user: { id: string; role: Role },
  id: string,
): Promise<ReceiptResult> {
  const row = await prisma.booking.findFirst({ where: { id, ...ownBookings(user) }, select });
  if (!row) return { kind: 'not-found' };
  if (row.status !== 'COMPLETED' || row.completedAt === null) return { kind: 'not-finished' };

  const year = tunisYear(row.completedAt);
  // The jobs finished earlier this year; a tie on the exact moment is broken by the id.
  const before = await prisma.booking.count({
    where: {
      status: 'COMPLETED',
      completedAt: { gte: tunisYearStart(year), lt: row.completedAt },
    },
  });
  const sameMoment = await prisma.booking.count({
    where: { status: 'COMPLETED', completedAt: row.completedAt, id: { lt: row.id } },
  });

  const category = row.service?.category ?? row.provider.categories[0];
  const hasEstimate = row.estimateStatus === 'CONFIRMED' && row.estimatedPriceMinMillimes !== null;
  return {
    kind: 'ok',
    receipt: {
      number: receiptNumber(year, before + sameMoment + 1),
      issuedAt: row.completedAt.toISOString(),
      visitAt: row.scheduledAt.toISOString(),
      client: { name: row.client.name },
      provider: { name: row.provider.user.name },
      trade: category ? { fr: category.nameFr, ar: category.nameAr, en: category.nameEn } : null,
      area: { delegation: row.provider.delegation },
      services: row.service ? [{ title: row.service.title }] : [],
      estimate:
        hasEstimate && row.estimatedPriceMinMillimes !== null
          ? {
              minMillimes: row.estimatedPriceMinMillimes,
              maxMillimes: row.estimatedPriceMaxMillimes,
            }
          : null,
      finalPriceMillimes: row.finalPriceMillimes,
      finalPriceReason: row.finalPriceReason,
    },
  };
}
