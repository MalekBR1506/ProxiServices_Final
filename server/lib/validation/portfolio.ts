import { z } from 'zod';

import { COMMENT_TEXT_MAX, POST_TEXT_MAX } from '@/lib/portfolio/rules';

import { DEFAULT_LIMIT, MAX_LIMIT } from './booking';

// Input rules of the portfolio routes (docs/api-contract.md, "Portfolio posts"). An id in a path is
// checked with bookingIdSchema from ./booking (not empty, not too long).

const requiredText = (max: number) =>
  z
    .string({ error: (issue) => (issue.input === undefined ? 'Required' : 'Must be a string') })
    .trim()
    .min(1, 'Required')
    .max(max, `Must be at most ${max} characters`);

export const postTextSchema = requiredText(POST_TEXT_MAX);

// The text of a post comes from a multipart form: it is a string or absent.
export const createPostSchema = z.object({
  text: postTextSchema,
  bookingId: z
    .string()
    .trim()
    .min(1, 'Must not be empty')
    .max(64, 'Must be at most 64 characters')
    .optional(),
});

export type CreatePostInput = z.infer<typeof createPostSchema>;

export const createCommentSchema = z.object({ text: requiredText(COMMENT_TEXT_MAX) });

export type CreateCommentInput = z.infer<typeof createCommentSchema>;

const wholeNumber = z
  .string()
  .regex(/^[1-9]\d*$/, 'Must be an integer of 1 or more')
  .transform(Number);

const pageFields = {
  page: wholeNumber.optional(),
  limit: wholeNumber.pipe(z.number().max(MAX_LIMIT, `Must be at most ${MAX_LIMIT}`)).optional(),
};

// GET /api/portfolio/posts?providerId=&page=&limit=
export const listPostsQuerySchema = z.object({
  providerId: z.string().min(1, 'Required').max(64, 'Must be at most 64 characters'),
  ...pageFields,
});

export type ListPostsQuery = z.infer<typeof listPostsQuerySchema>;

// GET /api/portfolio/posts/{id}/comments?page=&limit=
export const listCommentsQuerySchema = z.object(pageFields);

export type ListCommentsQuery = z.infer<typeof listCommentsQuerySchema>;

export const PORTFOLIO_DEFAULT_LIMIT = DEFAULT_LIMIT;
