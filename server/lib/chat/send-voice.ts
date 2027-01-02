import type { Role } from '@/app/generated/prisma/client';
import { deleteFile, saveFile } from '@/lib/storage';

import { createMessage, type CreateMessageResult } from './create';
import { VOICE_FOLDER } from './voice';

// Sends a voice message: the sound is stored first (lib/storage.ts), then the message is created with its
// URL. When the message is not created (the booking is not the caller's, or the chat is closed) or the
// database fails, the file is deleted again, so no sound stays behind without a message.
export async function sendVoiceMessage(
  user: { id: string; role: Role },
  bookingId: string,
  sound: { bytes: Uint8Array; contentType: string; durationMs: number },
  origin: string,
): Promise<CreateMessageResult> {
  const { url } = await saveFile({
    folder: VOICE_FOLDER,
    bytes: sound.bytes,
    contentType: sound.contentType,
    origin,
  });
  try {
    const result = await createMessage(user, bookingId, {
      audioUrl: url,
      audioMs: sound.durationMs,
    });
    if (result.kind !== 'created') await deleteFile(url);
    return result;
  } catch (error) {
    await deleteFile(url);
    throw error;
  }
}
