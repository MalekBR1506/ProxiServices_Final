import type { Prisma } from '@/app/generated/prisma/client';
import { prisma } from '@/lib/prisma';
import type { AvailabilityInput, TimeOffInput } from '@/lib/validation/availability';

// The availability service layer: the weekly opening hours and the time off of the logged-in provider.
// See docs/api-contract.md, "Provider availability" and "Provider time off". Like lib/providers/service.ts,
// the provider is always found from the user id of the token, never from an id sent by the client.

async function profileIdOf(userId: string): Promise<string | null> {
  const profile = await prisma.providerProfile.findUnique({
    where: { userId },
    select: { id: true },
  });
  return profile?.id ?? null;
}

// ---- Weekly availability -------------------------------------------------------------------------

const availabilitySelect = {
  weekday: true,
  startMinute: true,
  endMinute: true,
} satisfies Prisma.WeeklyAvailabilitySelect;

const availabilityOrder = [
  { weekday: 'asc' },
  { startMinute: 'asc' },
] satisfies Prisma.WeeklyAvailabilityOrderByWithRelationInput[];

export type AvailabilityObject = { weekday: number; startMinute: number; endMinute: number };

export type AvailabilityResult =
  { kind: 'ok'; availability: AvailabilityObject[] } | { kind: 'not-found' };

// The week of the provider, sorted by weekday.
export async function getAvailability(userId: string): Promise<AvailabilityResult> {
  const providerId = await profileIdOf(userId);
  if (providerId === null) return { kind: 'not-found' };

  const availability = await prisma.weeklyAvailability.findMany({
    where: { providerId },
    select: availabilitySelect,
    orderBy: availabilityOrder,
  });
  return { kind: 'ok', availability };
}

// Replaces the whole week in one transaction: the old intervals are deleted and the new ones are
// created, or nothing changes.
export async function replaceAvailability(
  userId: string,
  input: AvailabilityInput,
): Promise<AvailabilityResult> {
  const providerId = await profileIdOf(userId);
  if (providerId === null) return { kind: 'not-found' };

  const [, , availability] = await prisma.$transaction([
    prisma.weeklyAvailability.deleteMany({ where: { providerId } }),
    prisma.weeklyAvailability.createMany({
      data: input.availability.map(({ weekday, startMinute, endMinute }) => ({
        providerId,
        weekday,
        startMinute,
        endMinute,
      })),
    }),
    prisma.weeklyAvailability.findMany({
      where: { providerId },
      select: availabilitySelect,
      orderBy: availabilityOrder,
    }),
  ]);
  return { kind: 'ok', availability };
}

// ---- Time off ------------------------------------------------------------------------------------

const timeOffSelect = {
  id: true,
  from: true,
  to: true,
  reason: true,
} satisfies Prisma.TimeOffSelect;

type TimeOffRow = Prisma.TimeOffGetPayload<{ select: typeof timeOffSelect }>;

// The dates leave as ISO 8601 strings (UTC), `reason` is null when there is none.
export type TimeOffObject = { id: string; from: string; to: string; reason: string | null };

function toTimeOff(row: TimeOffRow): TimeOffObject {
  return {
    id: row.id,
    from: row.from.toISOString(),
    to: row.to.toISOString(),
    reason: row.reason,
  };
}

export type TimeOffListResult =
  { kind: 'listed'; timeOffs: TimeOffObject[] } | { kind: 'not-found' };

// Every time off of the provider, the first to start first.
export async function listTimeOffs(userId: string): Promise<TimeOffListResult> {
  const providerId = await profileIdOf(userId);
  if (providerId === null) return { kind: 'not-found' };

  const rows = await prisma.timeOff.findMany({
    where: { providerId },
    select: timeOffSelect,
    orderBy: [{ from: 'asc' }, { id: 'asc' }],
  });
  return { kind: 'listed', timeOffs: rows.map(toTimeOff) };
}

export type TimeOffCreateResult =
  { kind: 'created'; timeOff: TimeOffObject } | { kind: 'not-found' };

export async function createTimeOff(
  userId: string,
  input: TimeOffInput,
): Promise<TimeOffCreateResult> {
  const providerId = await profileIdOf(userId);
  if (providerId === null) return { kind: 'not-found' };

  const row = await prisma.timeOff.create({
    data: {
      providerId,
      from: input.from,
      to: input.to,
      // An empty reason is stored as "no reason".
      reason: input.reason ? input.reason : null,
    },
    select: timeOffSelect,
  });
  return { kind: 'created', timeOff: toTimeOff(row) };
}

export type TimeOffDeleteResult =
  { kind: 'deleted'; timeOff: TimeOffObject } | { kind: 'not-found' };

// Deletes one time off of the caller. The time off of another provider is "not found", like one that
// does not exist, and the owner is in the delete too.
export async function deleteTimeOff(
  userId: string,
  timeOffId: string,
): Promise<TimeOffDeleteResult> {
  const providerId = await profileIdOf(userId);
  if (providerId === null) return { kind: 'not-found' };

  const own = await prisma.timeOff.findFirst({
    where: { id: timeOffId, providerId },
    select: timeOffSelect,
  });
  if (own === null) return { kind: 'not-found' };

  const { count } = await prisma.timeOff.deleteMany({ where: { id: own.id, providerId } });
  if (count === 0) return { kind: 'not-found' };
  return { kind: 'deleted', timeOff: toTimeOff(own) };
}
