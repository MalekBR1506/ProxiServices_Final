// The type of an image, read from its first bytes (the "magic number"), never from the file name or
// the Content-Type sent by the phone: both can say anything. Reusable for any upload of photos.

export type ImageType = 'image/jpeg' | 'image/png' | 'image/webp';

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function startsWith(bytes: Uint8Array, expected: readonly number[], at = 0): boolean {
  return expected.every((value, index) => bytes[at + index] === value);
}

function ascii(text: string): number[] {
  return [...text].map((letter) => letter.charCodeAt(0));
}

// 'image/jpeg', 'image/png' or 'image/webp', or null for anything else (gif, heic, pdf, text...).
export function detectImageType(bytes: Uint8Array): ImageType | null {
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (startsWith(bytes, PNG)) return 'image/png';
  // RIFF <4 bytes of size> WEBP
  if (
    bytes.length >= 12 &&
    startsWith(bytes, ascii('RIFF')) &&
    startsWith(bytes, ascii('WEBP'), 8)
  ) {
    return 'image/webp';
  }
  return null;
}
