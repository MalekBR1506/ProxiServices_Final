import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { put, del } = vi.hoisted(() => ({ put: vi.fn(), del: vi.fn() }));
vi.mock('@vercel/blob', () => ({ put, del }));

import { GET } from '@/app/api/uploads/[folder]/[file]/route';
import { contentTypeOf, deleteFile, localPathOf, readLocalFile, saveFile } from '@/lib/storage';

const BYTES = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
// 40 bytes that look like the start of an M4A file.
const AUDIO = new Uint8Array(40).map((_unused, index) => index);
let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), 'proxi-uploads-'));
  vi.stubEnv('UPLOADS_DIR', dir);
  vi.stubEnv('NODE_ENV', 'development');
  put.mockReset();
  del.mockReset();
});

afterEach(async () => {
  vi.unstubAllEnvs();
  await rm(dir, { recursive: true, force: true });
});

function routeParams(folder: string, file: string) {
  return { params: Promise.resolve({ folder, file }) };
}

describe('saveFile in development', () => {
  it('writes the bytes to the local folder under a random name', async () => {
    const { url } = await saveFile({
      folder: 'avatars',
      bytes: BYTES,
      contentType: 'image/jpeg',
      origin: 'http://192.168.1.20:3000',
    });
    expect(url).toMatch(
      /^http:\/\/192\.168\.1\.20:3000\/api\/uploads\/avatars\/[a-f0-9]{32}\.jpg$/,
    );
    const local = localPathOf(url);
    expect(local).not.toBeNull();
    expect(new Uint8Array(await readFile(local as string))).toEqual(BYTES);
    expect(put).not.toHaveBeenCalled();
  });

  it('gives two different names to two files', async () => {
    const a = await saveFile({ folder: 'avatars', bytes: BYTES, contentType: 'image/png' });
    const b = await saveFile({ folder: 'avatars', bytes: BYTES, contentType: 'image/png' });
    expect(a.url).not.toBe(b.url);
    expect(a.url).toMatch(/^\/api\/uploads\/avatars\/[a-f0-9]{32}\.png$/);
  });

  it('refuses an unknown content type or a bad folder', async () => {
    await expect(
      saveFile({ folder: 'avatars', bytes: BYTES, contentType: 'image/gif' }),
    ).rejects.toThrow('unsupported content type');
    await expect(
      saveFile({ folder: '../etc', bytes: BYTES, contentType: 'image/jpeg' }),
    ).rejects.toThrow('invalid folder');
  });
});

describe('deleteFile in development', () => {
  it('removes a saved file', async () => {
    const { url } = await saveFile({ folder: 'avatars', bytes: BYTES, contentType: 'image/webp' });
    await deleteFile(url);
    await expect(readFile(localPathOf(url) as string)).rejects.toThrow();
  });

  it('never throws: missing file, null, foreign URL', async () => {
    await expect(
      deleteFile('/api/uploads/avatars/0123456789abcdef0123456789abcdef.jpg'),
    ).resolves.toBeUndefined();
    await expect(deleteFile(null)).resolves.toBeUndefined();
    await expect(deleteFile('https://example.com/a.jpg')).resolves.toBeUndefined();
    expect(del).not.toHaveBeenCalled();
  });
});

describe('localPathOf', () => {
  it('accepts only names made by saveFile', () => {
    expect(localPathOf('/api/uploads/avatars/../../.env')).toBeNull();
    expect(localPathOf('/api/uploads/avatars/%2e%2e%2f.env')).toBeNull();
    expect(localPathOf('/api/uploads/avatars/photo.jpg')).toBeNull();
    expect(localPathOf('/api/uploads/a/b/0123456789abcdef0123456789abcdef.jpg')).toBeNull();
    expect(localPathOf('/other/avatars/0123456789abcdef0123456789abcdef.jpg')).toBeNull();
    expect(localPathOf('/api/uploads/avatars/0123456789abcdef0123456789abcdef.jpg')).toBe(
      path.join(dir, 'avatars', '0123456789abcdef0123456789abcdef.jpg'),
    );
  });

  it('knows the content type of each extension', () => {
    expect(contentTypeOf('a.jpg')).toBe('image/jpeg');
    expect(contentTypeOf('a.png')).toBe('image/png');
    expect(contentTypeOf('a.webp')).toBe('image/webp');
    expect(contentTypeOf('a.exe')).toBeNull();
  });
});

describe('in production (Vercel Blob)', () => {
  beforeEach(() => {
    vi.stubEnv('NODE_ENV', 'production');
  });

  it('saves a public file with the token of the environment', async () => {
    vi.stubEnv('BLOB_READ_WRITE_TOKEN', 'test-token');
    put.mockResolvedValue({ url: 'https://abc.public.blob.vercel-storage.com/avatars/x.jpg' });
    const { url } = await saveFile({ folder: 'avatars', bytes: BYTES, contentType: 'image/jpeg' });
    expect(url).toBe('https://abc.public.blob.vercel-storage.com/avatars/x.jpg');
    expect(put).toHaveBeenCalledWith(
      expect.stringMatching(/^avatars\/[a-f0-9]{32}\.jpg$/),
      expect.any(Buffer),
      { access: 'public', contentType: 'image/jpeg', token: 'test-token' },
    );
  });

  it('throws without the token, and stores nothing', async () => {
    vi.stubEnv('BLOB_READ_WRITE_TOKEN', '');
    await expect(
      saveFile({ folder: 'avatars', bytes: BYTES, contentType: 'image/jpeg' }),
    ).rejects.toThrow('BLOB_READ_WRITE_TOKEN is not set');
    expect(put).not.toHaveBeenCalled();
  });

  it('deletes a Blob URL, skips other hosts and never throws', async () => {
    vi.stubEnv('BLOB_READ_WRITE_TOKEN', 'test-token');
    const blobUrl = 'https://abc.public.blob.vercel-storage.com/avatars/x.jpg';
    await deleteFile(blobUrl);
    expect(del).toHaveBeenCalledWith(blobUrl, { token: 'test-token' });

    del.mockClear();
    await deleteFile('https://example.com/avatars/x.jpg');
    expect(del).not.toHaveBeenCalled();

    del.mockRejectedValue(new Error('down'));
    await expect(deleteFile(blobUrl)).resolves.toBeUndefined();
  });

  it('the local route answers 404', async () => {
    const response = await GET(
      new Request('http://localhost/x'),
      routeParams('avatars', '0123456789abcdef0123456789abcdef.jpg'),
    );
    expect(response.status).toBe(404);
  });
});

describe('GET /api/uploads/{folder}/{file} in development', () => {
  it('serves a saved file with its content type', async () => {
    const { url } = await saveFile({ folder: 'avatars', bytes: BYTES, contentType: 'image/png' });
    const file = url.split('/').pop() as string;
    const response = await GET(new Request(`http://localhost${url}`), routeParams('avatars', file));
    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toBe('image/png');
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(BYTES);
  });

  it('says it accepts ranges, and sends the whole file with its length without a Range header', async () => {
    const { url } = await saveFile({ folder: 'voice', bytes: AUDIO, contentType: 'audio/mp4' });
    const file = url.split('/').pop() as string;
    const response = await GET(new Request(`http://localhost${url}`), routeParams('voice', file));
    expect(response.status).toBe(200);
    expect(response.headers.get('Accept-Ranges')).toBe('bytes');
    expect(response.headers.get('Content-Length')).toBe(String(AUDIO.length));
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(AUDIO);
  });

  it('answers a Range with 206 and only those bytes (iOS plays an m4a only this way)', async () => {
    const { url } = await saveFile({ folder: 'voice', bytes: AUDIO, contentType: 'audio/mp4' });
    const file = url.split('/').pop() as string;
    const get = (range: string) =>
      GET(
        new Request(`http://localhost${url}`, { headers: { Range: range } }),
        routeParams('voice', file),
      );

    const first = await get('bytes=0-1');
    expect(first.status).toBe(206);
    expect(first.headers.get('Content-Range')).toBe(`bytes 0-1/${AUDIO.length}`);
    expect(first.headers.get('Content-Length')).toBe('2');
    expect(new Uint8Array(await first.arrayBuffer())).toEqual(AUDIO.subarray(0, 2));

    const last = await get('bytes=-10');
    expect(last.status).toBe(206);
    expect(new Uint8Array(await last.arrayBuffer())).toEqual(AUDIO.subarray(AUDIO.length - 10));

    const open = await get('bytes=20-');
    expect(open.status).toBe(206);
    expect(open.headers.get('Content-Range')).toBe(`bytes 20-${AUDIO.length - 1}/${AUDIO.length}`);

    // An end past the end of the file is cut to the end.
    const long = await get('bytes=30-9999');
    expect(long.headers.get('Content-Range')).toBe(`bytes 30-${AUDIO.length - 1}/${AUDIO.length}`);
  });

  it('answers 416 for a range outside of the file, and ignores a header it does not understand', async () => {
    const { url } = await saveFile({ folder: 'voice', bytes: AUDIO, contentType: 'audio/mp4' });
    const file = url.split('/').pop() as string;
    const get = (range: string) =>
      GET(
        new Request(`http://localhost${url}`, { headers: { Range: range } }),
        routeParams('voice', file),
      );

    for (const range of [`bytes=${AUDIO.length}-`, 'bytes=500-600', 'bytes=-0', 'bytes=5-2']) {
      const refused = await get(range);
      expect(refused.status).toBe(416);
      expect(refused.headers.get('Content-Range')).toBe(`bytes */${AUDIO.length}`);
    }
    for (const range of ['bytes=', 'bytes=-', 'items=0-1', 'bytes=0-1,5-6']) {
      expect((await get(range)).status).toBe(200);
    }
  });

  it('answers 404 for a missing or unsafe name', async () => {
    for (const [folder, file] of [
      ['avatars', '0123456789abcdef0123456789abcdef.jpg'],
      ['avatars', '..'],
      ['..', '.env'],
    ]) {
      const response = await GET(new Request('http://localhost/x'), routeParams(folder, file));
      expect(response.status).toBe(404);
      expect(await response.json()).toEqual({
        error: { code: 'NOT_FOUND', message: 'File not found.' },
      });
    }
    expect(await readLocalFile('avatars', 'nope.jpg')).toBeNull();
  });
});
