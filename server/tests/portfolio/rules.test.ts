import { describe, expect, it } from 'vitest';

import {
  COMMENT_LIMIT_PER_HOUR,
  COMMENT_LIMIT_PER_MINUTE,
  isCommentRateLimited,
  maskContacts,
} from '@/lib/portfolio/rules';
import {
  createCommentSchema,
  createPostSchema,
  listCommentsQuerySchema,
  listPostsQuerySchema,
} from '@/lib/validation/portfolio';

describe('maskContacts', () => {
  it('masks emails', () => {
    expect(maskContacts('écris-moi à sami.t@gmail.com merci')).toBe('écris-moi à *** merci');
  });

  it('masks Tunisian phone numbers written in the usual ways', () => {
    for (const phone of [
      '98765432',
      '98 765 432',
      '98.765.432',
      '98-765-432',
      '+216 98 765 432',
      '0021698765432',
    ]) {
      expect(maskContacts(`appelle ${phone} stp`)).toBe('appelle *** stp');
    }
  });

  it('masks several at once, and Arabic text around them', () => {
    expect(maskContacts('رقمي 98765432 أو a@b.tn')).toBe('رقمي *** أو ***');
  });

  it('leaves ordinary text, short numbers and prices alone', () => {
    for (const text of ['Très beau travail !', 'Fait en 2 heures pour 120 DT', 'ref A98765432B']) {
      expect(maskContacts(text)).toBe(text);
    }
  });
});

describe('isCommentRateLimited', () => {
  it('allows up to the limits and refuses at them', () => {
    expect(isCommentRateLimited(0, 0)).toBe(false);
    expect(isCommentRateLimited(COMMENT_LIMIT_PER_MINUTE - 1, 10)).toBe(false);
    expect(isCommentRateLimited(COMMENT_LIMIT_PER_MINUTE, 10)).toBe(true);
    expect(isCommentRateLimited(1, COMMENT_LIMIT_PER_HOUR - 1)).toBe(false);
    expect(isCommentRateLimited(1, COMMENT_LIMIT_PER_HOUR)).toBe(true);
  });
});

describe('the portfolio schemas', () => {
  it('a post text is trimmed, required and at most 500 characters', () => {
    expect(createPostSchema.safeParse({ text: '  Salle de bain refaite  ' })).toMatchObject({
      success: true,
      data: { text: 'Salle de bain refaite' },
    });
    expect(createPostSchema.safeParse({ text: '   ' }).success).toBe(false);
    expect(createPostSchema.safeParse({}).success).toBe(false);
    expect(createPostSchema.safeParse({ text: 'a'.repeat(500) }).success).toBe(true);
    expect(createPostSchema.safeParse({ text: 'a'.repeat(501) }).success).toBe(false);
    expect(createPostSchema.safeParse({ text: 'ok', bookingId: '' }).success).toBe(false);
  });

  it('a comment is trimmed, required and at most 300 characters', () => {
    expect(createCommentSchema.safeParse({ text: ' Bravo ' })).toMatchObject({
      success: true,
      data: { text: 'Bravo' },
    });
    expect(createCommentSchema.safeParse({ text: '' }).success).toBe(false);
    expect(createCommentSchema.safeParse({ text: 'a'.repeat(300) }).success).toBe(true);
    expect(createCommentSchema.safeParse({ text: 'a'.repeat(301) }).success).toBe(false);
  });

  it('the list queries need a providerId and a sane page and limit', () => {
    expect(listPostsQuerySchema.safeParse({}).success).toBe(false);
    expect(
      listPostsQuerySchema.safeParse({ providerId: 'p1', page: '2', limit: '50' }),
    ).toMatchObject({
      success: true,
      data: { page: 2, limit: 50 },
    });
    expect(listPostsQuerySchema.safeParse({ providerId: 'p1', limit: '51' }).success).toBe(false);
    expect(listPostsQuerySchema.safeParse({ providerId: 'p1', page: '0' }).success).toBe(false);
    expect(listCommentsQuerySchema.safeParse({ page: 'abc' }).success).toBe(false);
    expect(listCommentsQuerySchema.safeParse({}).success).toBe(true);
  });
});
