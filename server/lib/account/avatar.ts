import { detectImageType } from '@/lib/media/image-type';
import { prisma } from '@/lib/prisma';
import { deleteFile, saveFile } from '@/lib/storage';

// The profile photo of a user (docs/api-contract.md, "Profile photo"). The file is stored with
// lib/storage.ts in the folder "avatars"; User.avatarUrl keeps its URL (null = no photo: the app shows
// the initials).

// About 2 MB. The app sends a square photo of 512 px compressed to JPEG, far below this.
export const AVATAR_MAX_BYTES = 2 * 1024 * 1024;
export const AVATAR_FOLDER = 'avatars';

export type AvatarCheck =
  | { ok: true; contentType: 'image/jpeg' | 'image/png' | 'image/webp' }
  | { ok: false; problem: 'too-large' | 'bad-type' };

export function checkAvatar(bytes: Uint8Array): AvatarCheck {
  if (bytes.byteLength > AVATAR_MAX_BYTES) return { ok: false, problem: 'too-large' };
  const contentType = detectImageType(bytes);
  return contentType === null ? { ok: false, problem: 'bad-type' } : { ok: true, contentType };
}

// Stores the new photo, points the user to it, then deletes the old file. When the database can not
// be updated, the new file is deleted again and the error goes on: the user keeps the old photo.
// Returns the new URL, or null when the user no longer exists.
export async function replaceAvatar(
  userId: string,
  bytes: Uint8Array,
  contentType: string,
  origin: string,
): Promise<string | null> {
  const before = await prisma.user.findUnique({
    where: { id: userId },
    select: { avatarUrl: true },
  });
  if (before === null) return null;

  const { url } = await saveFile({ folder: AVATAR_FOLDER, bytes, contentType, origin });
  try {
    await prisma.user.update({ where: { id: userId }, data: { avatarUrl: url } });
  } catch (error) {
    await deleteFile(url);
    throw error;
  }
  await deleteFile(before.avatarUrl);
  return url;
}

// Removes the photo of a user (their own, or by an admin): avatarUrl becomes null, then the file is
// deleted. Returns false when the user does not exist. Removing when there is no photo is fine.
export async function removeAvatar(userId: string): Promise<boolean> {
  const before = await prisma.user.findUnique({
    where: { id: userId },
    select: { avatarUrl: true },
  });
  if (before === null) return false;
  if (before.avatarUrl !== null) {
    await prisma.user.update({ where: { id: userId }, data: { avatarUrl: null } });
    await deleteFile(before.avatarUrl);
  }
  return true;
}
