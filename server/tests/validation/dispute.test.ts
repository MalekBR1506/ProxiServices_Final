import { describe, expect, it } from 'vitest';

import {
  decisionSchema,
  evidenceQuerySchema,
  reportResponseSchema,
} from '../../lib/validation/dispute';

describe('reportResponseSchema', () => {
  it('trims the text and accepts up to 3 photos', () => {
    const parsed = reportResponseSchema.parse({
      text: '   Je suis venu, personne n’a ouvert.  ',
      photos: ['https://cdn.example.tn/a.jpg', '/uploads/b.jpg', '/uploads/c.jpg'],
    });
    expect(parsed.text).toBe('Je suis venu, personne n’a ouvert.');
    expect(parsed.photos).toHaveLength(3);
  });

  it('works without photos', () => {
    expect(reportResponseSchema.safeParse({ text: 'Je suis bien venu hier.' }).success).toBe(true);
  });

  it.each([
    ['no text', {}],
    ['a text that is too short', { text: 'non' }],
    ['a text that is too long', { text: 'x'.repeat(1001) }],
    ['more than 3 photos', { text: 'Je suis bien venu hier.', photos: ['/a', '/b', '/c', '/d'] }],
    [
      'a photo that is not a url or a path',
      { text: 'Je suis bien venu hier.', photos: ['ftp://x'] },
    ],
    ['a photo that is not text', { text: 'Je suis bien venu hier.', photos: [1] }],
  ])('refuses %s', (_name, body) => {
    expect(reportResponseSchema.safeParse(body).success).toBe(false);
  });

  it('ignores what it does not know (the responder is the logged-in user)', () => {
    const parsed = reportResponseSchema.parse({
      text: 'Je suis bien venu hier.',
      responderId: 'someone-else',
    });
    expect(parsed).not.toHaveProperty('responderId');
  });
});

describe('decisionSchema', () => {
  it.each(['NO_ACTION', 'WARNING', 'CREDIT', 'SUSPENSION'])(
    'accepts %s with a reason',
    (outcome) => {
      expect(decisionSchema.safeParse({ outcome, reason: 'Preuves du chat.' }).success).toBe(true);
    },
  );

  it.each([
    ['no outcome', { reason: 'Preuves du chat.' }],
    ['an unknown outcome', { outcome: 'REFUND', reason: 'Preuves du chat.' }],
    ['no reason', { outcome: 'WARNING' }],
    ['a blank reason', { outcome: 'WARNING', reason: '     ' }],
    ['a reason that is too short', { outcome: 'WARNING', reason: 'ok' }],
    ['a reason that is too long', { outcome: 'WARNING', reason: 'x'.repeat(501) }],
    ['an empty user id', { outcome: 'WARNING', reason: 'Preuves du chat.', userId: '' }],
  ])('refuses %s', (_name, body) => {
    expect(decisionSchema.safeParse(body).success).toBe(false);
  });

  it('takes an optional userId', () => {
    expect(
      decisionSchema.parse({ outcome: 'WARNING', reason: 'Preuves du chat.', userId: 'u1' }).userId,
    ).toBe('u1');
  });
});

describe('evidenceQuerySchema', () => {
  it('needs a report id', () => {
    expect(evidenceQuerySchema.safeParse({}).success).toBe(false);
    expect(evidenceQuerySchema.safeParse({ reportId: '' }).success).toBe(false);
    expect(evidenceQuerySchema.safeParse({ reportId: 'r1' }).success).toBe(true);
  });
});
