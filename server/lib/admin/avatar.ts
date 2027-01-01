import { removeAvatar } from '@/lib/account/avatar';
import { prisma } from '@/lib/prisma';

// An admin removes the profile photo of a provider (an offensive picture, a logo, someone else's face):
// avatarUrl of the provider's account becomes null and the file is deleted (lib/account/avatar.ts).
// `profileId` is the id of the provider profile, like the other admin provider routes. Returns false
// when the provider does not exist. Removing when there is no photo is fine.
//
// Not written to the admin log yet: AdminActionType has no value for it, and adding one is a schema
// change with its own migration.
export async function removeProviderAvatar(profileId: string): Promise<boolean> {
  const profile = await prisma.providerProfile.findUnique({
    where: { id: profileId },
    select: { userId: true },
  });
  if (profile === null) return false;
  return removeAvatar(profile.userId);
}
