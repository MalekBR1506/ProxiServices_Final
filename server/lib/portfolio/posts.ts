import { prisma } from '@/lib/prisma';
import { deleteFile, saveFile } from '@/lib/storage';
import { PORTFOLIO_DEFAULT_LIMIT, type CreatePostInput } from '@/lib/validation/portfolio';

import { POST_PHOTO_FOLDER } from './rules';
import { postSelect, serializePost, type PostObject } from './serialize';

// Portfolio posts (docs/api-contract.md, "Portfolio posts"). The files go through lib/storage.ts (folder
// "portfolio"), the same storage as the profile and job photos.

// A post is public when its provider is APPROVED. The owner always sees their own posts.
function visibleTo(userId: string) {
  return { OR: [{ provider: { status: 'APPROVED' as const } }, { provider: { userId } }] };
}

export type CreateResult =
  | { kind: 'created'; post: PostObject }
  | { kind: 'no-profile' }
  | { kind: 'not-approved' }
  | { kind: 'bad-booking' };

export type PhotoInput = { bytes: Uint8Array; contentType: string };

// Creates a post. The photos are stored first; if the row can not be written, they are removed again.
export async function createPost(
  userId: string,
  input: CreatePostInput,
  photos: readonly PhotoInput[],
  origin: string,
): Promise<CreateResult> {
  const profile = await prisma.providerProfile.findUnique({
    where: { userId },
    select: { id: true, status: true },
  });
  if (!profile) return { kind: 'no-profile' };
  if (profile.status !== 'APPROVED') return { kind: 'not-approved' };

  // The job must be one of this provider's finished bookings.
  if (input.bookingId !== undefined) {
    const booking = await prisma.booking.findFirst({
      where: { id: input.bookingId, providerId: profile.id, status: 'COMPLETED' },
      select: { id: true },
    });
    if (!booking) return { kind: 'bad-booking' };
  }

  const urls: string[] = [];
  try {
    for (const photo of photos) {
      const { url } = await saveFile({
        folder: POST_PHOTO_FOLDER,
        bytes: photo.bytes,
        contentType: photo.contentType,
        origin,
      });
      urls.push(url);
    }
    const row = await prisma.portfolioPost.create({
      data: {
        providerId: profile.id,
        text: input.text,
        bookingId: input.bookingId ?? null,
        photos: { create: urls.map((url, position) => ({ url, position })) },
      },
      select: postSelect(userId),
    });
    return { kind: 'created', post: serializePost(row) };
  } catch (error) {
    await Promise.all(urls.map((url) => deleteFile(url)));
    throw error;
  }
}

export type PostsPage = { items: PostObject[]; page: number; limit: number; total: number };

// The posts of one provider, newest first. null when the provider does not exist or is not public.
export async function listPosts(
  userId: string,
  providerId: string,
  query: { page?: number; limit?: number },
): Promise<PostsPage | null> {
  const page = query.page ?? 1;
  const limit = query.limit ?? PORTFOLIO_DEFAULT_LIMIT;
  const provider = await prisma.providerProfile.findFirst({
    where: { id: providerId, OR: [{ status: 'APPROVED' }, { userId }] },
    select: { id: true },
  });
  if (!provider) return null;

  const [rows, total] = await prisma.$transaction([
    prisma.portfolioPost.findMany({
      where: { providerId },
      select: postSelect(userId),
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.portfolioPost.count({ where: { providerId } }),
  ]);
  return { items: rows.map(serializePost), page, limit, total };
}

export async function getPost(userId: string, id: string): Promise<PostObject | null> {
  const row = await prisma.portfolioPost.findFirst({
    where: { id, ...visibleTo(userId) },
    select: postSelect(userId),
  });
  return row ? serializePost(row) : null;
}

export type DeleteResult = { kind: 'deleted' } | { kind: 'not-found' } | { kind: 'forbidden' };

// Only the provider who wrote the post deletes it. A post that is not visible to the caller is a 404.
export async function deletePost(userId: string, id: string): Promise<DeleteResult> {
  const post = await prisma.portfolioPost.findFirst({
    where: { id, ...visibleTo(userId) },
    select: { provider: { select: { userId: true } }, photos: { select: { url: true } } },
  });
  if (!post) return { kind: 'not-found' };
  if (post.provider.userId !== userId) return { kind: 'forbidden' };

  // Photos, likes and comments go with the row (cascade); the files are removed after.
  await prisma.portfolioPost.delete({ where: { id } });
  await Promise.all(post.photos.map((photo) => deleteFile(photo.url)));
  return { kind: 'deleted' };
}
