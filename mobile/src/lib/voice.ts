import { File } from 'expo-file-system';

// The voice messages of the chat (docs/api-contract.md, "Send a voice message"): the limits of a
// recording, the multipart body, and the helpers of the player. No React and no expo-audio here, so
// everything is tested in __tests__/voice.test.ts.

// The same limits as the server: 1 to 60 seconds. The recorder stops by itself at the maximum.
export const VOICE_MIN_MS = 1_000;
export const VOICE_MAX_MS = 60_000;

// A voice is recorded in AAC (.m4a), mono, at 32 kbit/s: about 240 KB a minute, far below the 2 MB
// the server accepts. 22.05 kHz is enough for speech.
export const VOICE_SAMPLE_RATE = 22_050;
export const VOICE_BIT_RATE = 32_000;

// "0:07", "1:00". Used for the timer of the recording and for the length of a message.
export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const seconds = total % 60;
  return `${Math.floor(total / 60)}:${String(seconds).padStart(2, '0')}`;
}

// The length to send for a recording that lasted `measuredMs`: whole milliseconds, at most one minute.
// null when it is shorter than a second (the server refuses it): nothing is sent.
export function voiceDurationMs(measuredMs: number): number | null {
  const ms = Math.round(measuredMs);
  if (!Number.isFinite(ms) || ms < VOICE_MIN_MS) return null;
  return Math.min(ms, VOICE_MAX_MS);
}

export type VoiceClip = { uri: string; durationMs: number };

// The multipart body of POST /api/bookings/{id}/messages. Since Expo SDK 58 the global fetch does not
// accept the old { uri, name, type } object in a FormData: the file is an expo-file-system File.
export function voiceForm({ uri, durationMs }: VoiceClip): FormData {
  const form = new FormData();
  form.append('audio', new File(uri) as unknown as Blob);
  form.append('durationMs', String(durationMs));
  return form;
}

// The i18n key of the message to show when the voice message was not sent. Without network it is the
// voice message too ("could not be sent, try again"), not the general network text.
export function voiceErrorKey(code: string): string {
  switch (code) {
    case 'FILE_TOO_LARGE':
      return 'voice.tooLarge';
    case 'UNSUPPORTED_FILE_TYPE':
      return 'voice.badType';
    default:
      return 'voice.failed';
  }
}

// How much of a message was played, from 0 to 1. The duration of the player is 0 until the sound is
// loaded: the length written in the message is used then.
export function playbackRatio(
  currentSeconds: number,
  playerSeconds: number,
  messageMs: number | null,
): number {
  const total = playerSeconds > 0 ? playerSeconds : (messageMs ?? 0) / 1000;
  if (!(total > 0) || !(currentSeconds > 0)) return 0;
  return Math.min(1, currentSeconds / total);
}

// Only one voice message plays at a time: a message that starts asks the one that plays to stop.
let stopCurrent: (() => void) | null = null;

export function claimPlayback(stop: () => void): void {
  if (stopCurrent && stopCurrent !== stop) stopCurrent();
  stopCurrent = stop;
}

export function releasePlayback(stop: () => void): void {
  if (stopCurrent === stop) stopCurrent = null;
}
