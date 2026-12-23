import { Prisma } from '@/app/generated/prisma/client';
import { prisma } from '@/lib/prisma';
import { PORTFOLIO_DEFAULT_LIMIT, type ListCommentsQuery } from '@/lib/validation/portfolio';

import { isCommentRateLimited, maskContacts } from './rules';
import { commentSelect, serializeComment, type CommentObject } from './serialize';

// Likes and comments of the portfolio posts (docs/api-contract.md, "Portfolio posts").

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

// The post as far as these rules need it: visible to the caller (APPROVED provider, or the owner).
function findVisiblePost(userId: string, postId: string) {
  return prisma.portfolioPost.findFirst({
    where: {
      id: postId,
      OR: [{ provider: { status: 'APPROVED' } }, { provider: { userId } }],
    },
    select: { id: true, provider: { select: { userId: true } } },
  });
}

export type LikeState = { liked: boolean; likeCount: number };
export type LikeResult = ({ kind: 'ok' } & LikeState) | { kind: 'not-found' };

// Likes (liked = true) or unlikes a post. Both are idempotent: a second like, or an unlike of a post
// that is not liked, changes nothing. A user has at most one like per post (unique key).
export async function setLike(userId: string, postId: string, liked: boolean): Promise<LikeResult> {
  const post = await findVisiblePost(userId, postId);
  if (!post) return { kind: 'not-found' };

  if (liked) {
    try {
      await prisma.postLike.create({ data: { postId, userId } });
    } catch (error) {
      // Two likes at the same moment: the second one hits the unique key and is the same like.
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') {
        throw error;
      }
    }
  } else {
    await prisma.postLike.deleteMany({ where: { postId, userId } });
  }
  const likeCount = await prisma.postLike.count({ where: { postId } });
  return { kind: 'ok', liked, likeCount };
}

export type CommentsPage = {
  items: CommentObject[];
  page: number;
  limit: number;
  total: number;
};

// The comments of a post that were not removed, newest first. null when the post is not visible.
export async function listComments(
  userId: string,
  postId: string,
  query: ListCommentsQuery,
): Promise<CommentsPage | null> {
  const post = await findVisiblePost(userId, postId);
  if (!post) return null;
  const page = query.page ?? 1;
  const limit = query.limit ?? PORTFOLIO_DEFAULT_LIMIT;
  const where = { postId, deletedAt: null };

  const [rows, total] = await prisma.$transaction([
    prisma.postComment.findMany({
      where,
      select: commentSelect,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.postComment.count({ where }),
  ]);
  return {
    items: rows.map((row) => serializeComment(row, userId, post.provider.userId)),
    page,
    limit,
    total,
  };
}

export type AddCommentResult =
  { kind: 'created'; comment: CommentObject } | { kind: 'not-found' } | { kind: 'rate-limited' };

// Adds a comment. Phone numbers and emails in the text are replaced by "***" before it is saved.
export async function addComment(
  userId: string,
  postId: string,
  text: string,
  now: Date = new Date(),
): Promise<AddCommentResult> {
  const post = await findVisiblePost(userId, postId);
  if (!post) return { kind: 'not-found' };

  const [lastMinute, lastHour] = await Promise.all([
    prisma.postComment.count({
      where: { authorId: userId, createdAt: { gt: new Date(now.getTime() - MINUTE_MS) } },
    }),
    prisma.postComment.count({
      where: { authorId: userId, createdAt: { gt: new Date(now.getTime() - HOUR_MS) } },
    }),
  ]);
  if (isCommentRateLimited(lastMinute, lastHour)) return { kind: 'rate-limited' };

  const row = await prisma.postComment.create({
    data: { postId, authorId: userId, text: maskContacts(text) },
    select: commentSelect,
  });
  return {
    kind: 'created',
    comment: serializeComment(row, userId, post.provider.userId),
  };
}

export type RemoveCommentResult =
  { kind: 'removed' } | { kind: 'not-found' } | { kind: 'forbidden' };

// Soft delete. The author removes their own comment; the owner of the post hides any comment on it.
export async function removeComment(
  userId: string,
  postId: string,
  commentId: string,
): Promise<RemoveCommentResult> {
  const post = await findVisiblePost(userId, postId);
  if (!post) return { kind: 'not-found' };
  const comment = await prisma.postComment.findFirst({
    where: { id: commentId, postId, deletedAt: null },
    select: { authorId: true },
  });
  if (!comment) return { kind: 'not-found' };
  if (comment.authorId !== userId && post.provider.userId !== userId) {
    return { kind: 'forbidden' };
  }
  await prisma.postComment.update({ where: { id: commentId }, data: { deletedAt: new Date() } });
  return { kind: 'removed' };
}
