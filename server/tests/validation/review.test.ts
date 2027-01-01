import { describe, expect, it } from 'vitest';

import { validationError } from '../../lib/api-error';
import { bookingIdSchema } from '../../lib/validation/booking';
import {
  COMMENT_MAX,
  COMMENT_MIN,
  createReviewSchema,
  RATING_MAX,
  RATING_MIN,
} from '../../lib/validation/review';

const valid = { rating: 5, comment: 'Travail rapide et propre.' };

// The `fields` of the error response for an input that must be refused (the contract shape).
async function fieldsOf(input: unknown) {
  const result = createReviewSchema.safeParse(input);
  if (result.success) throw new Error('the input was accepted but must be refused');
  const response = validationError(result.error);
  expect(response.status).toBe(400);
  const body = await response.json();
  expect(body.error.code).toBe('VALIDATION_ERROR');
  return body.error.fields as Record<string, string>;
}

describe('createReviewSchema: valid input', () => {
  it('accepts the example of the contract', () => {
    expect(createReviewSchema.parse(valid)).toEqual(valid);
  });

  it.each([1, 2, 3, 4, 5])('accepts the rating %i', (rating) => {
    expect(createReviewSchema.parse({ ...valid, rating }).rating).toBe(rating);
  });

  it('trims the comment', () => {
    expect(createReviewSchema.parse({ ...valid, comment: '  Très bien.  ' }).comment).toBe(
      'Très bien.',
    );
  });

  it('accepts a comment of exactly the shortest and the longest size', () => {
    expect(
      createReviewSchema.safeParse({ ...valid, comment: 'a'.repeat(COMMENT_MIN) }).success,
    ).toBe(true);
    expect(
      createReviewSchema.safeParse({ ...valid, comment: 'a'.repeat(COMMENT_MAX) }).success,
    ).toBe(true);
  });

  it('accepts Arabic and accented text', () => {
    const comment = 'خدمة ممتازة، شكرا. Très pro, merci !';
    expect(createReviewSchema.parse({ ...valid, comment }).comment).toBe(comment);
  });

  it('ignores what the client must not choose', () => {
    const parsed = createReviewSchema.parse({
      ...valid,
      bookingId: 'cm4bk0001',
      clientId: 'someone-else',
      providerId: 'cm4pp0001',
      photos: ['data:image/jpeg;base64,/9j/4AAQSkZJRg=='],
      id: 'x',
    });
    expect(parsed).toEqual(valid);
  });
});

describe('createReviewSchema: rating', () => {
  it.each([0, RATING_MIN - 1, RATING_MAX + 1, 6, -1, 100])(
    'refuses the rating %i',
    async (rating) => {
      const fields = await fieldsOf({ ...valid, rating });
      expect(Object.keys(fields)).toEqual(['rating']);
    },
  );

  it.each([2.5, 4.9, 0.5])('refuses the rating %f that is not a whole number', async (rating) => {
    expect(await fieldsOf({ ...valid, rating })).toEqual({ rating: 'Must be an integer' });
  });

  it.each(['5', 'five', true, null, [], {}, Number.NaN, Infinity])(
    'refuses a rating that is not a number: %o',
    async (rating) => {
      const fields = await fieldsOf({ ...valid, rating });
      expect(Object.keys(fields)).toEqual(['rating']);
    },
  );

  it('says it is required when it is missing', async () => {
    expect(await fieldsOf({ comment: valid.comment })).toEqual({ rating: 'Required' });
  });
});

describe('createReviewSchema: comment', () => {
  it('refuses an empty comment and one made of spaces', async () => {
    expect(Object.keys(await fieldsOf({ ...valid, comment: '' }))).toEqual(['comment']);
    expect(Object.keys(await fieldsOf({ ...valid, comment: '   \n\t ' }))).toEqual(['comment']);
  });

  it('refuses a comment that is too long, counted after the spaces are removed', async () => {
    const fields = await fieldsOf({ ...valid, comment: 'a'.repeat(COMMENT_MAX + 1) });
    expect(fields).toEqual({ comment: `Must be at most ${COMMENT_MAX} characters` });
    expect(
      createReviewSchema.safeParse({ ...valid, comment: ` ${'a'.repeat(COMMENT_MAX)} ` }).success,
    ).toBe(true);
  });

  it.each([123, null, true, ['a'], {}])(
    'refuses a comment that is not a string: %o',
    async (comment) => {
      expect(await fieldsOf({ ...valid, comment })).toEqual({ comment: 'Must be a string' });
    },
  );

  it('says it is required when it is missing', async () => {
    expect(await fieldsOf({ rating: 5 })).toEqual({ comment: 'Required' });
  });
});

describe('createReviewSchema: the whole input', () => {
  it('reports every wrong field at once, one message each', async () => {
    expect(await fieldsOf({ rating: 9, comment: '' })).toEqual({
      rating: `Must be at most ${RATING_MAX}`,
      comment: `Must be at least ${COMMENT_MIN} character`,
    });
  });

  it.each([null, undefined, 'text', 5, []])('refuses a body that is not an object: %o', (input) => {
    expect(createReviewSchema.safeParse(input).success).toBe(false);
  });

  it('reports both fields as required for an empty object', async () => {
    expect(await fieldsOf({})).toEqual({ rating: 'Required', comment: 'Required' });
  });
});

describe('the booking id of the route (bookingIdSchema)', () => {
  it('accepts a normal id and refuses an empty or absurdly long one', () => {
    expect(bookingIdSchema.safeParse('cm4bk0001').success).toBe(true);
    expect(bookingIdSchema.safeParse('').success).toBe(false);
    expect(bookingIdSchema.safeParse('a'.repeat(65)).success).toBe(false);
  });
});
