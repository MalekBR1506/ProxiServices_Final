// The type of a sound, read from its first bytes, never from the file name or the Content-Type sent by
// the phone (both can say anything). The voice messages of the chat are recorded by the app as AAC in
// an MP4 container (.m4a) on both Android and iPhone, so this is the only type accepted.

export type AudioType = 'audio/mp4';

// An MP4 file starts with a box: 4 bytes of size, then "ftyp", then the "brand" of the file. These are
// the brands of audio files (M4A) and of the plain MP4 recorded by the phones. "heic", "avif", "qt  "
// (video of the camera) and the others are refused.
const BRANDS = ['M4A ', 'M4B ', 'mp41', 'mp42', 'isom', 'iso2', '3gp4', '3gp5', '3gp6'];

function ascii(bytes: Uint8Array, start: number, length: number): string {
  return String.fromCharCode(...bytes.subarray(start, start + length));
}

// 'audio/mp4', or null for anything else (mp3, wav, an image, text...).
export function detectAudioType(bytes: Uint8Array): AudioType | null {
  if (bytes.length < 12 || ascii(bytes, 4, 4) !== 'ftyp') return null;
  return BRANDS.includes(ascii(bytes, 8, 4)) ? 'audio/mp4' : null;
}
