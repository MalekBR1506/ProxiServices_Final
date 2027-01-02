import { detectAudioType, type AudioType } from '@/lib/media/audio-type';

// The voice messages of the chat (docs/api-contract.md, "Send a voice message"). The file is stored with
// lib/storage.ts in the folder "voice"; the message keeps its URL (`audioUrl`) and its length in
// milliseconds (`audioMs`).

export const VOICE_FOLDER = 'voice';
// The app stops recording at 60 seconds. The server can only trust the length the phone sends: it does not
// decode the sound, so the size limit below is the real protection.
export const VOICE_MAX_MS = 60_000;
export const VOICE_MIN_MS = 1_000;
// About 2 MB. The app records AAC at 32 kbit/s, mono: a minute is about 240 KB, far below this.
export const VOICE_MAX_BYTES = 2 * 1024 * 1024;

export type VoiceCheck =
  { ok: true; contentType: AudioType } | { ok: false; problem: 'too-large' | 'bad-type' };

export function checkVoice(bytes: Uint8Array): VoiceCheck {
  if (bytes.byteLength > VOICE_MAX_BYTES) return { ok: false, problem: 'too-large' };
  const contentType = detectAudioType(bytes);
  return contentType === null ? { ok: false, problem: 'bad-type' } : { ok: true, contentType };
}

// The length sent with the file: a whole number of milliseconds, 1 to 60 seconds. FormData sends text,
// so "12345" is accepted and "12.5", "abc", "" and "1e3" are not.
export function parseDuration(value: FormDataEntryValue | null): number | null {
  if (typeof value !== 'string' || !/^\d{1,6}$/.test(value)) return null;
  const ms = Number(value);
  return ms >= VOICE_MIN_MS && ms <= VOICE_MAX_MS ? ms : null;
}

// The start of the URL the phone used to reach the server ("http://192.168.1.20:3000"), for the address of
// the sound in development. `next dev -H 0.0.0.0` reports the host "0.0.0.0" in request.url, which a phone
// cannot open: the Host header of the request is used instead. In production the sound is on Vercel Blob
// and the origin is not used.
export function requestOrigin(request: Request): string {
  const url = new URL(request.url);
  const host = request.headers.get('host');
  return host && /^[A-Za-z0-9.\-:[\]]+$/.test(host) ? `${url.protocol}//${host}` : url.origin;
}
