import { describe, expect, it } from 'vitest';
import { checkVoice, parseDuration, requestOrigin, VOICE_MAX_BYTES } from '@/lib/chat/voice';

const header = [0, 0, 0, 24, ...Buffer.from('ftypM4A '), 0, 0, 0, 0];

describe('checkVoice', () => {
  it('accepts an m4a file', () => {
    expect(checkVoice(Uint8Array.from(header))).toEqual({ ok: true, contentType: 'audio/mp4' });
  });

  it('refuses a file that is too large, even with a good header', () => {
    const big = new Uint8Array(VOICE_MAX_BYTES + 1);
    big.set(header);
    expect(checkVoice(big)).toEqual({ ok: false, problem: 'too-large' });
  });

  it('refuses another type', () => {
    expect(checkVoice(Buffer.from('RIFF....WAVEfmt '))).toEqual({ ok: false, problem: 'bad-type' });
  });
});

describe('parseDuration', () => {
  it('accepts whole milliseconds from 1 to 60 seconds', () => {
    expect(parseDuration('1000')).toBe(1000);
    expect(parseDuration('12345')).toBe(12345);
    expect(parseDuration('60000')).toBe(60000);
  });

  it.each(['999', '60001', '12.5', '1e3', '-5', 'abc', '', '0000001000000'])(
    'refuses "%s"',
    (value) => {
      expect(parseDuration(value)).toBeNull();
    },
  );

  it('refuses a missing value or a file', () => {
    expect(parseDuration(null)).toBeNull();
    expect(parseDuration(new File(['x'], 'a.m4a'))).toBeNull();
  });
});

describe('requestOrigin', () => {
  it('uses the Host header, which is the address the phone used', () => {
    const request = new Request('http://0.0.0.0:3000/api/x', {
      headers: { host: '192.168.1.20:3000' },
    });
    expect(requestOrigin(request)).toBe('http://192.168.1.20:3000');
  });

  it('falls back to the URL without a usable Host header', () => {
    expect(requestOrigin(new Request('http://localhost:3000/api/x'))).toBe('http://localhost:3000');
    const odd = new Request('http://localhost:3000/api/x', { headers: { host: 'a b/c' } });
    expect(requestOrigin(odd)).toBe('http://localhost:3000');
  });
});
