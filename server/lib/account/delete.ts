import { randomBytes } from 'node:crypto';

import type { Role } from '@/app/generated/prisma/client';
import { verifyPassword } from '@/lib/auth/password';
import { prisma } from '@/lib/prisma';

// Deleting an account (docs/api-contract.md, "Delete my account"; what is erased and what is kept is
// in docs/database.md, "Deleting an account"). The user row is NOT removed: bookings and reviews point
// to it, and the other person must keep them. Its personal data is replaced by fixed values and
// `deletedAt` is set.

// The name every deleted account gets: the app shows it where the name of the user was.
export const DELETED_NAME = 'Utilisateur supprimé';

// The email is unique and required, so a deleted account keeps a unique, unusable one. ".invalid" can
// never be registered or receive mail (RFC 2606).
export function deletedEmail(id: string): string {
  return `deleted-${id}@deleted.invalid`;
}

export type DeleteAccountResult =
  // The account is erased. avatarUrl is the photo it had (null: none) and voiceUrls the sounds of its voice
  // messages: the caller deletes the files once the transaction is saved (lib/storage.ts).
  | { kind: 'deleted'; avatarUrl: string | null; voiceUrls: string[] }
  // The password is not the one of the account: nothing was changed.
  | { kind: 'wrong-password' }
  // The account does not exist or is already deleted: nothing was changed.
  | { kind: 'gone' };

// Everything happens in ONE transaction: the password is checked first, then, in this order,
//  1. the bookings of the user that are still to come (PENDING or ACCEPTED, date in the future) are
//     CANCELLED, as a client and as a provider. Past and IN_PROGRESS bookings are kept as they are.
//     (The other person is not notified: there is no notification route yet.)
//  2. the chat messages, then the chat conversations of the user are deleted, and so are the
//     notifications of the user (their text can name a person or a place), and so are the favourites
//     of the user (the user row stays, so the cascade of the foreign key does not fire);
//  3. a provider profile is hidden: status SUSPENDED (the search only lists APPROVED), bio and phone
//     emptied (both columns are required, so they become an empty text), latitude and longitude
//     cleared (where the provider works is personal data);
//  4. the user is anonymised: fixed name, an unusable email, no phone, no profile photo, a random
//     password hash that nothing can match, and deletedAt = now.
// If any step fails, nothing is changed.
export function deleteAccount(
  user: { id: string; role: Role },
  password: string,
): Promise<DeleteAccountResult> {
  return prisma.$transaction(async (tx): Promise<DeleteAccountResult> => {
    const stored = await tx.user.findUnique({
      where: { id: user.id },
      select: { passwordHash: true, deletedAt: true, avatarUrl: true },
    });
    if (!stored || stored.deletedAt) return { kind: 'gone' };
    if (!(await verifyPassword(password, stored.passwordHash))) {
      return { kind: 'wrong-password' };
    }

    const now = new Date();
    const avatarUrl = stored.avatarUrl;

    await tx.booking.updateMany({
      where: {
        status: { in: ['PENDING', 'ACCEPTED'] },
        scheduledAt: { gt: now },
        OR: [{ clientId: user.id }, { provider: { userId: user.id } }],
      },
      data: { status: 'CANCELLED' },
    });

    // The voice messages of the user are erased (the voice is personal data); their text messages stay in
    // the chat of the booking, with the name "Utilisateur supprimé".
    const voices = await tx.bookingMessage.findMany({
      where: { senderId: user.id, audioUrl: { not: null } },
      select: { audioUrl: true },
    });
    await tx.bookingMessage.deleteMany({ where: { senderId: user.id, audioUrl: { not: null } } });

    await tx.chatMessage.deleteMany({ where: { conversation: { userId: user.id } } });
    await tx.chatConversation.deleteMany({ where: { userId: user.id } });
    await tx.notification.deleteMany({ where: { userId: user.id } });
    // The favourites of the user: the cascade does not fire, the user row stays.
    await tx.favourite.deleteMany({ where: { userId: user.id } });

    await tx.providerProfile.updateMany({
      where: { userId: user.id },
      data: { status: 'SUSPENDED', bio: '', phone: '', latitude: null, longitude: null },
    });

    // Only a user that is not deleted yet: two requests at the same moment can not both succeed.
    const anonymised = await tx.user.updateMany({
      where: { id: user.id, deletedAt: null },
      data: {
        name: DELETED_NAME,
        email: deletedEmail(user.id),
        phone: null,
        avatarUrl: null,
        passwordHash: randomBytes(32).toString('hex'),
        deletedAt: now,
      },
    });
    return anonymised.count === 0
      ? { kind: 'gone' }
      : {
          kind: 'deleted',
          avatarUrl,
          voiceUrls: voices.flatMap((voice) => (voice.audioUrl === null ? [] : [voice.audioUrl])),
        };
  });
}
