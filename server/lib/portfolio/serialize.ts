import type { Prisma } from '@/app/generated/prisma/client';

// The objects of the portfolio routes (docs/api-contract.md, "Portfolio posts").

export const postSelect = (userId: string) =>
  ({
    id: true,
    text: true,
    bookingId: true,
    createdAt: true,
    provider: {
      select: {
        id: true,
        userId: true,
        status: true,
        user: { select: { name: true, avatarUrl: true } },
      },
    },
    photos: { select: { id: true, url: true }, orderBy: { position: 'asc' } },
    likes: { where: { userId }, select: { id: true }, take: 1 },
    _count: { select: { likes: true, comments: { where: { deletedAt: null } } } },
  }) satisfies Prisma.PortfolioPostSelect;

type PostRow = Prisma.PortfolioPostGetPayload<{ select: ReturnType<typeof postSelect> }>;

export type PostObject = {
  id: string;
  text: string;
  bookingId: string | null;
  createdAt: string;
  provider: { id: string; name: string; avatarUrl: string | null };
  photos: { id: string; url: string }[];
  likeCount: number;
  commentCount: number;
  likedByMe: boolean;
};

export function serializePost(row: PostRow): PostObject {
  return {
    id: row.id,
    text: row.text,
    bookingId: row.bookingId,
    createdAt: row.createdAt.toISOString(),
    provider: {
      id: row.provider.id,
      name: row.provider.user.name,
      avatarUrl: row.provider.user.avatarUrl,
    },
    photos: row.photos,
    likeCount: row._count.likes,
    commentCount: row._count.comments,
    likedByMe: row.likes.length > 0,
  };
}

export const commentSelect = {
  id: true,
  text: true,
  createdAt: true,
  authorId: true,
  author: { select: { name: true, avatarUrl: true } },
} satisfies Prisma.PostCommentSelect;

type CommentRow = Prisma.PostCommentGetPayload<{ select: typeof commentSelect }>;

export type CommentObject = {
  id: string;
  text: string;
  createdAt: string;
  author: { id: string; name: string; avatarUrl: string | null };
  // The author and the owner of the post can remove it.
  canDelete: boolean;
};

export function serializeComment(
  row: CommentRow,
  userId: string,
  postOwnerUserId: string,
): CommentObject {
  return {
    id: row.id,
    text: row.text,
    createdAt: row.createdAt.toISOString(),
    author: { id: row.authorId, name: row.author.name, avatarUrl: row.author.avatarUrl },
    canDelete: row.authorId === userId || postOwnerUserId === userId,
  };
}
