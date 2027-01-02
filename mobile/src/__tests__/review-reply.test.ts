import ar from '@/i18n/ar.json';
import en from '@/i18n/en.json';
import fr from '@/i18n/fr.json';
import { ApiError } from '@/lib/api';
import type { ProviderReview } from '@/lib/providers';
import {
  MY_REVIEWS_PAGE,
  REPLY_EDIT_WINDOW_MS,
  REPLY_MAX,
  myReviewsPath,
  replyAction,
  replyErrorMessage,
  replyProblem,
  withReview,
} from '@/lib/review-reply';

const NOW = new Date('2027-01-10T12:00:00.000Z');

const review = (patch: Partial<ProviderReview> = {}): ProviderReview => ({
  id: 'r1',
  rating: 5,
  comment: 'Très bien.',
  authorName: 'Leila K.',
  createdAt: '2027-01-08T10:00:00.000Z',
  reply: null,
  replyAt: null,
  ...patch,
});

describe('replyProblem', () => {
  it('accepts 2 to 500 characters once the spaces around are removed', () => {
    expect(replyProblem('ok')).toBeNull();
    expect(replyProblem('a'.repeat(REPLY_MAX))).toBeNull();
    expect(replyProblem(`  ${'a'.repeat(REPLY_MAX)}  `)).toBeNull();
  });

  it('refuses a reply that is empty, one character, or only spaces', () => {
    expect(replyProblem('')).toBe('tooShort');
    expect(replyProblem('a')).toBe('tooShort');
    expect(replyProblem('      ')).toBe('tooShort');
  });

  it('refuses a reply of more than 500 characters', () => {
    expect(replyProblem('a'.repeat(REPLY_MAX + 1))).toBe('tooLong');
  });
});

describe('replyAction', () => {
  it('is "reply" while there is no reply', () => {
    expect(replyAction(review(), NOW)).toBe('reply');
  });

  it('is "edit" during the 24 hours after the first reply, the last moment included', () => {
    const at = (ms: number) => new Date(NOW.getTime() - ms).toISOString();
    expect(replyAction(review({ reply: 'Merci', replyAt: at(1000) }), NOW)).toBe('edit');
    expect(replyAction(review({ reply: 'Merci', replyAt: at(REPLY_EDIT_WINDOW_MS) }), NOW)).toBe(
      'edit',
    );
  });

  it('is null after the 24 hours, or when the date of the reply is not known', () => {
    const late = new Date(NOW.getTime() - REPLY_EDIT_WINDOW_MS - 1).toISOString();
    expect(replyAction(review({ reply: 'Merci', replyAt: late }), NOW)).toBeNull();
    expect(replyAction(review({ reply: 'Merci', replyAt: null }), NOW)).toBeNull();
    expect(replyAction(review({ reply: 'Merci', replyAt: 'not a date' }), NOW)).toBeNull();
  });

  it('uses the same 24 hours as the server', () => {
    expect(REPLY_EDIT_WINDOW_MS).toBe(24 * 60 * 60 * 1000);
  });
});

describe('myReviewsPath', () => {
  it('asks the newest reviews of the profile, 20 by page', () => {
    expect(myReviewsPath('p 1', 2)).toBe(
      `/api/providers/p%201/reviews?sort=recent&page=2&limit=${MY_REVIEWS_PAGE}`,
    );
    expect(MY_REVIEWS_PAGE).toBe(20);
  });
});

describe('withReview', () => {
  it('replaces the review with the same id and keeps the order and the others', () => {
    const list = [review({ id: 'a' }), review({ id: 'b' }), review({ id: 'c' })];
    const answered = review({ id: 'b', reply: 'Merci', replyAt: NOW.toISOString() });
    const next = withReview(list, answered);
    expect(next.map((item) => item.id)).toEqual(['a', 'b', 'c']);
    expect(next[1]).toBe(answered);
    expect(next[0]).toBe(list[0]);
    expect(list[1]?.reply).toBeNull();
  });
});

describe('replyErrorMessage', () => {
  const error = (code: string, status = 409) => new ApiError({ status, code, message: code });

  it('has a text of its own for each code of the reply routes, in the current language', () => {
    for (const code of [
      'REPLY_ALREADY_EXISTS',
      'REPLY_NOT_FOUND',
      'REPLY_EDIT_EXPIRED',
      'NOT_FOUND',
      'FORBIDDEN',
      'VALIDATION_ERROR',
    ]) {
      const text = replyErrorMessage(error(code));
      expect(text).not.toBe('');
      expect(text).not.toBe(replyErrorMessage(error('SOMETHING_ELSE')));
    }
  });

  it('falls back to the general message for another error or something that is not an ApiError', () => {
    expect(replyErrorMessage(error('SOMETHING_ELSE', 500))).not.toBe('');
    expect(replyErrorMessage(new Error('boom'))).not.toBe('');
  });
});

describe('the texts of "Mes avis"', () => {
  const keysOf = (value: unknown, prefix = ''): string[] =>
    typeof value === 'object' && value !== null
      ? Object.entries(value).flatMap(([key, child]) => keysOf(child, `${prefix}${key}.`))
      : [prefix];
  const placeholders = (text: string) =>
    [...text.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]).sort();
  const flat = (value: unknown, prefix = ''): Record<string, string> =>
    typeof value === 'object' && value !== null
      ? Object.assign(
          {},
          ...Object.entries(value).map(([key, child]) => flat(child, `${prefix}${key}.`)),
        )
      : { [prefix.slice(0, -1)]: String(value) };

  it('exists in French, English and Arabic with the same keys', () => {
    expect(keysOf(en.reviewReply).sort()).toEqual(keysOf(fr.reviewReply).sort());
    expect(keysOf(ar.reviewReply).sort()).toEqual(keysOf(fr.reviewReply).sort());
  });

  it('uses the same {{placeholders}} in the three languages, and never an empty text', () => {
    const texts = { fr: flat(fr.reviewReply), en: flat(en.reviewReply), ar: flat(ar.reviewReply) };
    for (const [key, text] of Object.entries(texts.fr)) {
      expect(text.trim()).not.toBe('');
      expect(placeholders(texts.en[key] ?? '')).toEqual(placeholders(text));
      expect(placeholders(texts.ar[key] ?? '')).toEqual(placeholders(text));
    }
  });
});
