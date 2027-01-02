import { beforeEach, describe, expect, it, vi } from 'vitest';

import { sendVoiceMessage } from '@/lib/chat/send-voice';

// The order of the work and the cleanup of sendVoiceMessage: the file is stored first, then the message
// is created; a sound without a message is deleted again.
const { saveFile, deleteFile, createMessage } = vi.hoisted(() => ({
  saveFile: vi.fn(),
  deleteFile: vi.fn(),
  createMessage: vi.fn(),
}));
vi.mock('@/lib/storage', () => ({ saveFile, deleteFile }));
vi.mock('@/lib/chat/create', () => ({ createMessage }));

const user = { id: 'client-1', role: 'CLIENT' as const };
const sound = { bytes: Uint8Array.from([1, 2, 3]), contentType: 'audio/mp4', durationMs: 4200 };
const URL = 'http://phone/api/uploads/voice/a.m4a';

beforeEach(() => {
  saveFile.mockReset().mockResolvedValue({ url: URL });
  deleteFile.mockReset().mockResolvedValue(undefined);
  createMessage.mockReset();
});

describe('sendVoiceMessage', () => {
  it('stores the sound in the folder "voice", then creates the message with its URL and length', async () => {
    createMessage.mockResolvedValue({ kind: 'created', message: { id: 'm1' } });
    const result = await sendVoiceMessage(user, 'booking-1', sound, 'http://phone');
    expect(result).toEqual({ kind: 'created', message: { id: 'm1' } });
    expect(saveFile).toHaveBeenCalledWith({
      folder: 'voice',
      bytes: sound.bytes,
      contentType: 'audio/mp4',
      origin: 'http://phone',
    });
    expect(createMessage).toHaveBeenCalledWith(user, 'booking-1', { audioUrl: URL, audioMs: 4200 });
    expect(deleteFile).not.toHaveBeenCalled();
  });

  it.each(['not-found', 'closed'])('deletes the sound when the answer is %s', async (kind) => {
    createMessage.mockResolvedValue({ kind });
    expect(await sendVoiceMessage(user, 'booking-1', sound, 'http://phone')).toEqual({ kind });
    expect(deleteFile).toHaveBeenCalledWith(URL);
  });

  it('deletes the sound and rethrows when the database fails', async () => {
    createMessage.mockRejectedValue(new Error('database down'));
    await expect(sendVoiceMessage(user, 'booking-1', sound, 'http://phone')).rejects.toThrow(
      'database down',
    );
    expect(deleteFile).toHaveBeenCalledWith(URL);
  });

  it('creates no message when the sound cannot be stored', async () => {
    saveFile.mockRejectedValue(new Error('storage down'));
    await expect(sendVoiceMessage(user, 'booking-1', sound, 'http://phone')).rejects.toThrow(
      'storage down',
    );
    expect(createMessage).not.toHaveBeenCalled();
  });
});
