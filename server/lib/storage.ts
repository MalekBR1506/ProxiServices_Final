import { randomBytes } from 'node:crypto';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { del, put } from '@vercel/blob';

// Storage of uploaded files (profile photos, voice messages; review photos of I17 and the files of M24
// can use it too). Two functions, the same in every environment:
//
//   const { url } = await saveFile({ folder: 'avatars', bytes, contentType: 'image/jpeg', origin });
//   await deleteFile(oldUrl);
//
// - `folder` groups the files ("avatars", "reviews"...): lower-case letters, digits and "-" only.
// - The name of the file is random (never the name sent by the phone), with the extension of
//   `contentType`. Check the content first (lib/media/image-type.ts for images): this helper stores
//   what it is given.
// - `url` is what the app loads, and what is saved in the database. Pass it to deleteFile to remove
//   the file. deleteFile never throws: a file that is already gone, or a URL that is not one of ours
//   (an old seed value, another host), is simply skipped, so it is safe after the database was updated.
//
// Where the files go:
// - In production (NODE_ENV=production): Vercel Blob, public files. The token is read from the
//   environment variable BLOB_READ_WRITE_TOKEN (its name only is in .env.example). Without it,
//   saveFile throws: no file is stored anywhere else by mistake.
// - Otherwise (development, tests): the folder server/.uploads (git-ignored, or UPLOADS_DIR), served
//   by GET /api/uploads/{folder}/{file} (development only). `origin` is the start of the URL the phone
//   used to reach the server (new URL(request.url).origin), so the app can load the file from the
//   same address.

export const LOCAL_ROUTE = '/api/uploads';

const EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  // The voice messages of the chat (AAC in an MP4 container).
  'audio/mp4': 'm4a',
};

const FOLDER = /^[a-z0-9-]{1,32}$/;
// A file name made by saveFile: 32 hex characters and a known extension.
const FILE_NAME = /^[a-f0-9]{32}\.(jpg|png|webp|m4a)$/;

export type SaveFileInput = Readonly<{
  folder: string;
  bytes: Uint8Array;
  contentType: string;
  // For the development storage: the origin of the request ("http://192.168.1.20:3000").
  origin?: string;
}>;

function usesBlob(): boolean {
  return process.env.NODE_ENV === 'production';
}

function blobToken(): string {
  const token = process.env.BLOB_READ_WRITE_TOKEN;
  if (!token) throw new Error('BLOB_READ_WRITE_TOKEN is not set (see server/.env.example)');
  return token;
}

export function localDir(): string {
  return process.env.UPLOADS_DIR || path.join(process.cwd(), '.uploads');
}

// The path on disk of a URL of the development storage, or null when it is not one (or not safe:
// only "folder/file" names made by saveFile are accepted, so "../" can never leave the folder).
export function localPathOf(url: string): string | null {
  let pathname: string;
  try {
    pathname = new URL(url, 'http://local').pathname;
  } catch {
    return null;
  }
  if (!pathname.startsWith(`${LOCAL_ROUTE}/`)) return null;
  const [folder, file, ...rest] = pathname.slice(LOCAL_ROUTE.length + 1).split('/');
  if (rest.length > 0 || !FOLDER.test(folder ?? '') || !FILE_NAME.test(file ?? '')) return null;
  return path.join(localDir(), folder, file);
}

export function contentTypeOf(fileName: string): string | null {
  const extension = path.extname(fileName).slice(1);
  return Object.entries(EXTENSIONS).find(([, value]) => value === extension)?.[0] ?? null;
}

export async function saveFile({
  folder,
  bytes,
  contentType,
  origin,
}: SaveFileInput): Promise<{ url: string }> {
  const extension = EXTENSIONS[contentType];
  if (!extension) throw new Error(`saveFile: unsupported content type ${contentType}`);
  if (!FOLDER.test(folder)) throw new Error(`saveFile: invalid folder ${folder}`);
  const name = `${randomBytes(16).toString('hex')}.${extension}`;

  if (usesBlob()) {
    const blob = await put(`${folder}/${name}`, Buffer.from(bytes), {
      access: 'public',
      contentType,
      token: blobToken(),
    });
    return { url: blob.url };
  }

  const dir = path.join(localDir(), folder);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, name), bytes);
  return { url: `${origin ?? ''}${LOCAL_ROUTE}/${folder}/${name}` };
}

// Removes a file stored by saveFile. Never throws (see the top of the file).
export async function deleteFile(url: string | null | undefined): Promise<void> {
  if (!url) return;
  try {
    const local = localPathOf(url);
    if (local !== null) {
      await unlink(local);
      return;
    }
    if (usesBlob() && new URL(url).hostname.endsWith('.blob.vercel-storage.com')) {
      await del(url, { token: blobToken() });
    }
  } catch {
    // Already gone, or the storage is down: the database no longer points to it, nothing to do.
  }
}

// The bytes of a file of the development storage, for GET /api/uploads. null when there is none.
export async function readLocalFile(
  folder: string,
  file: string,
): Promise<{ bytes: Buffer; contentType: string } | null> {
  const local = localPathOf(`${LOCAL_ROUTE}/${folder}/${file}`);
  const contentType = contentTypeOf(file);
  if (local === null || contentType === null) return null;
  try {
    return { bytes: await readFile(local), contentType };
  } catch {
    return null;
  }
}
