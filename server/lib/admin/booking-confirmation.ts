import { prisma } from '@/lib/prisma';
import { authJson } from '@/lib/auth/responses';

// A client with 3 no-shows must confirm each new booking (`users.confirmEachBooking`, set by the
// warning steps, docs/admin.md). The create-booking route calls these two functions: without
// `confirmed: true` in the body it answers 409 CONFIRMATION_REQUIRED, and the app asks "Confirmez-vous
// ce rendez-vous ?" and sends the request again with `confirmed: true`.

export async function mustConfirmBooking(userId: string): Promise<boolean> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { confirmEachBooking: true },
  });
  return user?.confirmEachBooking === true;
}

// True when the booking can go on: the client does not have to confirm, or did.
export async function confirmationGiven(userId: string, confirmed: boolean | undefined) {
  return confirmed === true || !(await mustConfirmBooking(userId));
}

export function confirmationRequired(): Response {
  return authJson(
    {
      error: {
        code: 'CONFIRMATION_REQUIRED',
        message:
          'This client must confirm each booking: send the request again with confirmed true.',
      },
    },
    409,
  );
}
