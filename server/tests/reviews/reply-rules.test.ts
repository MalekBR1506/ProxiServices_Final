import { describe, expect, it } from 'vitest';

import { canEditReply, REPLY_EDIT_WINDOW_MS } from '../../lib/review/reply-rules';
import { serializeReview } from '../../lib/review/serialize';
import { REPLY_MAX, REPLY_MIN, replyReviewSchema } from '../../lib/validation/review';

// The rules of the reply of a provider that need no database (the routes and the database are tested
// in the next step of the task).

describe('the body of a reply', () => {
  const parse = (reply: unknown) => replyReviewSchema.safeParse({ reply });

  it('accepts 2 to 500 characters, and trims the spaces around', () => {
    expect(parse('Merci !')).toMatchObject({ success: true, data: { reply: 'Merci !' } });
    expect(parse('  Merci  ')).toMatchObject({ success: true, data: { reply: 'Merci' } });
    expect(parse('a'.repeat(REPLY_MIN)).success).toBe(true);
    expect(parse('a'.repeat(REPLY_MAX)).success).toBe(true);
  });

  it('refuses a reply that is too short, too long, empty or only spaces', () => {
    expect(parse('a').success).toBe(false);
    expect(parse('   ').success).toBe(false);
    expect(parse('').success).toBe(false);
    expect(parse('a'.repeat(REPLY_MAX + 1)).success).toBe(false);
  });

  it('counts the length after trimming', () => {
    expect(parse(` ${'a'.repeat(REPLY_MAX)} `).success).toBe(true);
    expect(parse(` a `).success).toBe(false);
  });

  it('refuses a missing or non-text reply, and lets Arabic text through', () => {
    expect(replyReviewSchema.safeParse({}).success).toBe(false);
    expect(parse(42).success).toBe(false);
    expect(parse(null).success).toBe(false);
    expect(parse('شكرا جزيلا').success).toBe(true);
  });
});

describe('the 24 hours to change a reply', () => {
  const written = new Date('2026-12-20T10:00:00.000Z');

  it('allows a change until 24 hours after the first reply, the last moment included', () => {
    expect(canEditReply(written, new Date(written.getTime()))).toBe(true);
    expect(canEditReply(written, new Date(written.getTime() + REPLY_EDIT_WINDOW_MS))).toBe(true);
  });

  it('refuses a change one millisecond later', () => {
    expect(canEditReply(written, new Date(written.getTime() + REPLY_EDIT_WINDOW_MS + 1))).toBe(
      false,
    );
  });
});

describe('the review object with a reply', () => {
  const row = {
    id: 'r1',
    bookingId: 'b1',
    rating: 4,
    comment: 'Très bien.',
    createdAt: new Date('2026-12-19T08:00:00.000Z'),
    client: { name: 'Leila Karoui' },
  };

  it('has a null reply until the provider writes one', () => {
    expect(serializeReview({ ...row, reply: null, replyAt: null })).toMatchObject({
      reply: null,
      replyAt: null,
    });
  });

  it('gives the reply and the time of the first reply', () => {
    const replyAt = new Date('2026-12-20T10:00:00.000Z');
    expect(serializeReview({ ...row, reply: 'Merci Leila !', replyAt })).toMatchObject({
      reply: 'Merci Leila !',
      replyAt: '2026-12-20T10:00:00.000Z',
    });
  });
});
