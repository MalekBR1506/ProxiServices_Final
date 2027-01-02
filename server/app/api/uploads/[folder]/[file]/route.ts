import { parseRange } from '@/lib/media/range';
import { readLocalFile } from '@/lib/storage';

// Development only: the files that lib/storage.ts saved in server/.uploads, so the app can load them
// (a profile photo, for example). In production the files are on Vercel Blob and this route answers
// 404. Only names made by saveFile are read: nothing else of the disk can be reached. A `Range` header
// is answered with 206 (and 416 outside of the file): iOS plays a voice message only with byte ranges.
export async function GET(
  request: Request,
  context: { params: Promise<{ folder: string; file: string }> },
) {
  const { folder, file } = await context.params;
  const found = process.env.NODE_ENV === 'production' ? null : await readLocalFile(folder, file);
  if (found === null) {
    return Response.json(
      { error: { code: 'NOT_FOUND', message: 'File not found.' } },
      { status: 404 },
    );
  }
  const size = found.bytes.length;
  const headers = {
    'Content-Type': found.contentType,
    'Cache-Control': 'public, max-age=86400',
    'Accept-Ranges': 'bytes',
  };
  const range = parseRange(request.headers.get('range'), size);

  if (range === 'unsatisfiable') {
    return new Response(null, {
      status: 416,
      headers: { ...headers, 'Content-Range': `bytes */${size}` },
    });
  }
  if (range !== null) {
    const part = found.bytes.subarray(range.start, range.end + 1);
    return new Response(new Uint8Array(part), {
      status: 206,
      headers: {
        ...headers,
        'Content-Range': `bytes ${range.start}-${range.end}/${size}`,
        'Content-Length': String(part.length),
      },
    });
  }
  return new Response(new Uint8Array(found.bytes), {
    status: 200,
    headers: { ...headers, 'Content-Length': String(size) },
  });
}
