import type { Prisma } from '@/app/generated/prisma/client';
import { prisma } from '@/lib/prisma';

// "Disponible / En pause" of a provider (docs/api-contract.md, "Provider pause"). One nullable column,
// ProviderProfile.pausedUntil:
//  - null: available;
//  - a date in the future: paused until then;
//  - a date in the past: available again, the pause ended by itself (nothing has to run at that time);
//  - PAUSED_UNTIL_BACK (9999-12-31): paused "until I come back", until the provider switches back.
// A paused provider is hidden from the search and can not be booked (409 PROVIDER_PAUSED). Their
// public page still opens, and the bookings already accepted go on as usual.

// The latest moment a DATETIME(3) column of MariaDB can hold: a pause with no end date.
export const PAUSED_UNTIL_BACK = new Date('9999-12-31T23:59:59.000Z');

// A DATETIME read as text, like `2026-12-23 10:00:00.000`: no time zone in it.
const DATABASE_DATETIME = /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(\.\d{1,6})?$/;

// A date that a raw SQL query gave as a string. The column holds UTC (what Prisma writes), but
// `new Date('2026-12-23 10:00:00')` would read a string without a time zone in the local time of the
// server (one hour off in Tunis): such a string is read as UTC.
function fromDatabaseText(text: string): Date {
  return new Date(DATABASE_DATETIME.test(text) ? `${text.replace(' ', 'T')}Z` : text);
}

// True while the pause is running. A raw SQL query can give the column as a string: it is read too.
export function isPaused(pausedUntil: Date | string | null | undefined, now: Date): boolean {
  if (pausedUntil === null || pausedUntil === undefined) return false;
  const until = pausedUntil instanceof Date ? pausedUntil : fromDatabaseText(pausedUntil);
  return !Number.isNaN(until.getTime()) && until.getTime() > now.getTime();
}

// What the API answers: `until` is the end of the pause (ISO date), or null when there is none
// (available, or paused "until I come back").
export type PauseObject = { paused: boolean; until: string | null };

export function pauseObject(pausedUntil: Date | null, now: Date): PauseObject {
  if (pausedUntil === null || !isPaused(pausedUntil, now)) return { paused: false, until: null };
  const untilBack = pausedUntil.getTime() >= PAUSED_UNTIL_BACK.getTime();
  return { paused: true, until: untilBack ? null : pausedUntil.toISOString() };
}

// The providers that are not paused at `now`, for the search (lib/search/query.ts) and the provider
// count of each category. Put it in an `AND` list: it has its own `OR`.
export function availableWhere(now: Date): Prisma.ProviderProfileWhereInput {
  return { OR: [{ pausedUntil: null }, { pausedUntil: { lte: now } }] };
}

// The pause of the logged-in provider (found from the user id of the token, never from an id that the
// client sends). null when the user has no provider profile.
export async function getMyPause(userId: string, now: Date): Promise<PauseObject | null> {
  const row = await prisma.providerProfile.findUnique({
    where: { userId },
    select: { pausedUntil: true },
  });
  return row ? pauseObject(row.pausedUntil, now) : null;
}

// Pauses the provider until `until`, or "until I come back" when `until` is null. A new pause replaces
// the one that was running. null when the user has no provider profile.
export async function startMyPause(
  userId: string,
  until: Date | null,
  now: Date,
): Promise<PauseObject | null> {
  const pausedUntil = until ?? PAUSED_UNTIL_BACK;
  const { count } = await prisma.providerProfile.updateMany({
    where: { userId },
    data: { pausedUntil },
  });
  return count === 0 ? null : pauseObject(pausedUntil, now);
}

// The provider is available again. Safe to call when they were not paused.
export async function endMyPause(userId: string): Promise<PauseObject | null> {
  const { count } = await prisma.providerProfile.updateMany({
    where: { userId },
    data: { pausedUntil: null },
  });
  return count === 0 ? null : { paused: false, until: null };
}
