import { describe, expect, it } from 'vitest';

import {
  adminChatFlagsQuerySchema,
  COMMENT_MAX,
  createChatFlagSchema,
  reviewChatFlagSchema,
} from '../../lib/validation/chat-flag';

describe('createChatFlagSchema', () => {
  it('accepts an answer by id or by text, with a reason and an optional comment', () => {
    expect(createChatFlagSchema.parse({ messageId: 'm1', reason: 'RUDE' })).toEqual({
      messageId: 'm1',
      reason: 'RUDE',
    });
    expect(
      createChatFlagSchema.parse({ answer: ' Bonjour ', reason: 'WRONG_TRADE', comment: ' non ' }),
    ).toEqual({ answer: 'Bonjour', reason: 'WRONG_TRADE', comment: 'non' });
  });

  it('takes a comment of only spaces as no comment', () => {
    expect(
      createChatFlagSchema.parse({ messageId: 'm1', reason: 'OTHER', comment: '   ' }).comment,
    ).toBeUndefined();
  });

  it.each([
    ['no answer at all', { reason: 'RUDE' }],
    ['both the id and the text', { messageId: 'm1', answer: 'x', reason: 'RUDE' }],
    ['an empty id', { messageId: '', reason: 'RUDE' }],
    ['an empty text', { answer: '  ', reason: 'RUDE' }],
    ['no reason', { messageId: 'm1' }],
    ['an unknown reason', { messageId: 'm1', reason: 'SPAM' }],
    [
      'a comment over 300 characters',
      { messageId: 'm1', reason: 'RUDE', comment: 'a'.repeat(COMMENT_MAX + 1) },
    ],
    ['a comment that is not text', { messageId: 'm1', reason: 'RUDE', comment: 5 }],
  ])('refuses %s', (_name, body) => {
    expect(createChatFlagSchema.safeParse(body).success).toBe(false);
  });

  it('accepts a comment of exactly 300 characters', () => {
    const comment = 'a'.repeat(COMMENT_MAX);
    expect(createChatFlagSchema.parse({ messageId: 'm1', reason: 'RUDE', comment }).comment).toBe(
      comment,
    );
  });
});

describe('adminChatFlagsQuerySchema', () => {
  it('reads the reason, the status and the page', () => {
    expect(
      adminChatFlagsQuerySchema.parse({ reason: 'RUDE', status: 'OPEN', page: '2', limit: '10' }),
    ).toEqual({
      reason: 'RUDE',
      status: 'OPEN',
      page: 2,
      limit: 10,
    });
  });

  it.each([{ reason: 'NOPE' }, { status: 'CLOSED' }, { page: '0' }, { limit: '51' }])(
    'refuses %j',
    (query) => {
      expect(adminChatFlagsQuerySchema.safeParse(query).success).toBe(false);
    },
  );
});

describe('reviewChatFlagSchema', () => {
  it('accepts REVIEWED with an optional note', () => {
    expect(reviewChatFlagSchema.parse({ status: 'REVIEWED' })).toEqual({ status: 'REVIEWED' });
    expect(reviewChatFlagSchema.parse({ status: 'REVIEWED', adminNote: ' ok ' }).adminNote).toBe(
      'ok',
    );
    expect(
      reviewChatFlagSchema.parse({ status: 'REVIEWED', adminNote: '  ' }).adminNote,
    ).toBeUndefined();
  });

  it.each([{}, { status: 'OPEN' }, { status: 'REVIEWED', adminNote: 'a'.repeat(501) }])(
    'refuses %j',
    (body) => {
      expect(reviewChatFlagSchema.safeParse(body).success).toBe(false);
    },
  );
});
