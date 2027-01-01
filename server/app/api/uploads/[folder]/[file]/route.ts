import { readLocalFile } from '@/lib/storage';

// Development only: the files that lib/storage.ts saved in server/.uploads, so the app can load them
// (a profile photo, for example). In production the files are on Vercel Blob and this route answers
// 404. Only names made by saveFile are read: nothing else of the disk can be reached.
export async function GET(
  _request: Request,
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
  return new Response(new Uint8Array(found.bytes), {
    status: 200,
    headers: { 'Content-Type': found.contentType, 'Cache-Control': 'public, max-age=86400' },
  });
}
