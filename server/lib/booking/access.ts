import type { Prisma, Role } from '@/app/generated/prisma/client';

// Who may see a booking (docs/bookings.md, rule 3): only the client who created it and the provider
// it was sent to. The list and the detail routes use this one filter, so they can not disagree.
//
// The filter is built from the logged-in user, never from the request. A booking that exists but is
// not the caller's is simply not matched: the route answers as if it did not exist.
export function ownBookings(user: { id: string; role: Role }): Prisma.BookingWhereInput {
  return user.role === 'PROVIDER' ? { provider: { userId: user.id } } : { clientId: user.id };
}
