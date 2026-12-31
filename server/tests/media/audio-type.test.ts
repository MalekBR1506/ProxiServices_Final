import { describe, expect, it } from 'vitest';
import { detectAudioType } from '@/lib/media/audio-type';

function mp4(brand: string): Uint8Array {
  return Uint8Array.from([0, 0, 0, 24, ...Buffer.from('ftyp'), ...Buffer.from(brand), 0, 0, 0, 0]);
}

describe('detectAudioType', () => {
  it.each(['M4A ', 'mp42', 'isom', '3gp4'])('accepts the brand %s', (brand) => {
    expect(detectAudioType(mp4(brand))).toBe('audio/mp4');
  });

  it('refuses a brand that is not audio', () => {
    expect(detectAudioType(mp4('heic'))).toBeNull();
    expect(detectAudioType(mp4('qt  '))).toBeNull();
  });

  it('refuses other files and short input', () => {
    expect(
      detectAudioType(Buffer.from('ID3\u0004\u0000\u0000\u0000\u0000\u0000\u0000\u0000\u0000')),
    ).toBeNull();
    expect(
      detectAudioType(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0])),
    ).toBeNull();
    expect(detectAudioType(new Uint8Array(0))).toBeNull();
    expect(detectAudioType(Buffer.from('ftyp'))).toBeNull();
  });
});
