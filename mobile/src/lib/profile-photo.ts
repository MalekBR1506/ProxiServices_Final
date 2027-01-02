import { File } from 'expo-file-system';

import { api, ApiError } from './api';

// The profile photo of the logged-in user (docs/api-contract.md, "Profile photo"). The picture comes
// from the camera (components/account/FaceCamera.tsx) or the gallery, is cut to a square and compressed
// (lib/photo-prepare.ts), then sent here. The server checks the type and the size again.

// The photo that is sent: a square of this side, in JPEG with this quality (0 to 1). About 50 to
// 100 KB, far below the 2 MB limit of the server.
export const AVATAR_SIDE = 512;
export const AVATAR_QUALITY = 0.7;

export type CropRect = { originX: number; originY: number; width: number; height: number };

// The largest square in the middle of a picture of this size (the face is in the middle of the frame).
export function squareCrop({ width, height }: { width: number; height: number }): CropRect {
  const side = Math.floor(Math.min(width, height));
  return {
    originX: Math.floor((width - side) / 2),
    originY: Math.floor((height - side) / 2),
    width: side,
    height: side,
  };
}

// The multipart body of PUT /api/account/avatar. Since Expo SDK 58 the global fetch does not accept the
// old { uri, name, type } object in a FormData: the file is an expo-file-system File.
export function avatarForm(uri: string): FormData {
  const form = new FormData();
  form.append('photo', new File(uri) as unknown as Blob);
  return form;
}

export async function uploadAvatar(uri: string): Promise<string> {
  const { avatarUrl } = await api.put<{ avatarUrl: string }>(
    '/api/account/avatar',
    avatarForm(uri),
  );
  return avatarUrl;
}

export async function deleteAvatar(): Promise<void> {
  await api.delete('/api/account/avatar');
}

// The i18n key of the message to show when sending or removing the photo failed.
export function photoErrorKey(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === 'FILE_TOO_LARGE') return 'photo.tooLarge';
    if (error.code === 'UNSUPPORTED_FILE_TYPE') return 'photo.badType';
    if (error.code === 'NETWORK_ERROR') return 'errors.network';
  }
  return 'photo.failed';
}
