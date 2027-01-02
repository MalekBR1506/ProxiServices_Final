import type { BookingStatus, Role } from '@/app/generated/prisma/client';

// The lifecycle of a booking (docs/bookings.md, "Who can do each change"): which status can become
// which, and who can make the change. Typed with the Prisma enums, so a status or a role that does
// not exist is a type error.

// Only the two parties of a booking can change it. An ADMIN never can.
export type TransitionRole = Extract<Role, 'CLIENT' | 'PROVIDER'>;

// From a status, to a status, who. A change that is not in this list is not allowed. The final
// statuses (DECLINED, CANCELLED, COMPLETED, EXPIRED) are never in the "from" column. Nobody asks for
// EXPIRED: the server sets it (lib/booking/expire.ts).
export const TRANSITIONS = [
  { from: 'PENDING', to: 'ACCEPTED', role: 'PROVIDER' },
  { from: 'PENDING', to: 'DECLINED', role: 'PROVIDER' },
  { from: 'PENDING', to: 'CANCELLED', role: 'CLIENT' },
  { from: 'ACCEPTED', to: 'ON_THE_WAY', role: 'PROVIDER' },
  { from: 'ACCEPTED', to: 'IN_PROGRESS', role: 'PROVIDER' },
  { from: 'ACCEPTED', to: 'CANCELLED', role: 'CLIENT' },
  { from: 'ON_THE_WAY', to: 'IN_PROGRESS', role: 'PROVIDER' },
  { from: 'ON_THE_WAY', to: 'CANCELLED', role: 'CLIENT' },
  { from: 'IN_PROGRESS', to: 'COMPLETED', role: 'PROVIDER' },
] as const satisfies readonly { from: BookingStatus; to: BookingStatus; role: TransitionRole }[];

// Can this role change a booking from `from` to `to`?
export function canTransition(from: BookingStatus, to: BookingStatus, role: Role): boolean {
  return TRANSITIONS.some(
    (transition) => transition.from === from && transition.to === to && transition.role === role,
  );
}

// Can this role ever ask for the status `to`, whatever the current status is? A role that can not
// gets 403; a role that can, but from the wrong current status, gets 409 (docs/api-contract.md,
// "Change the status").
export function canRequestStatus(to: BookingStatus, role: Role): boolean {
  return TRANSITIONS.some((transition) => transition.to === to && transition.role === role);
}
