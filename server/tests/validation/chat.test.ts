import { describe, expect, it } from 'vitest';

import { validationError } from '../../lib/api-error';
import { chatRequestSchema, MAX_MESSAGE_LENGTH } from '../../lib/validation/chat';

const valid = { message: "fuite d'eau sous l'évier" };

// The `fields` of the error response for an input that must be refused (the contract shape).
async function fieldsOf(input: unknown) {
  const result = chatRequestSchema.safeParse(input);
  if (result.success) throw new Error('the input was accepted but must be refused');
  const response = validationError(result.error);
  expect(response.status).toBe(400);
  expect(response.headers.get('content-type')).toMatch(/application\/json/);
  const body = await response.json();
  expect(body.error.code).toBe('VALIDATION_ERROR');
  return body.error.fields as Record<string, string>;
}

describe('chatRequestSchema: valid input', () => {
  it('accepts a first message: only the message', () => {
    expect(chatRequestSchema.parse(valid)).toEqual(valid);
  });

  it('accepts a message of a conversation that exists', () => {
    const input = { ...valid, conversationId: 'cmxa7cnlr0000moercod3ldxi' };

    expect(chatRequestSchema.parse(input)).toEqual(input);
  });

  it('accepts a message with the position of the user', () => {
    const input = { ...valid, lat: 36.8065, lng: 10.1815 };

    expect(chatRequestSchema.parse(input)).toEqual(input);
  });

  it('accepts everything at once', () => {
    const input = { conversationId: 'abc123', message: 'bonjour', lat: -33.9, lng: -70.6 };

    expect(chatRequestSchema.parse(input)).toEqual(input);
  });

  it('trims the message', () => {
    expect(chatRequestSchema.parse({ message: '  bonjour \n' }).message).toBe('bonjour');
  });

  it('trims the conversation id', () => {
    expect(chatRequestSchema.parse({ ...valid, conversationId: '  abc123 ' }).conversationId).toBe(
      'abc123',
    );
  });

  it.each(["fuite d'eau sous l'évier", '3andi mochkla fil kahraba', 'عندي مشكلة في الكهرباء'])(
    'accepts the message %j (French, derja, Arabic)',
    (message) => {
      expect(chatRequestSchema.parse({ message }).message).toBe(message);
    },
  );

  it('ignores a field it does not know', () => {
    const parsed = chatRequestSchema.parse({ ...valid, role: 'ADMIN', userId: 'someone' });

    expect(parsed).toEqual(valid);
  });
});

describe('chatRequestSchema: message', () => {
  it('accepts 1 character', () => {
    expect(chatRequestSchema.safeParse({ message: 'a' }).success).toBe(true);
  });

  it(`accepts ${MAX_MESSAGE_LENGTH} characters`, () => {
    expect(chatRequestSchema.safeParse({ message: 'a'.repeat(MAX_MESSAGE_LENGTH) }).success).toBe(
      true,
    );
  });

  it(`refuses ${MAX_MESSAGE_LENGTH + 1} characters`, async () => {
    expect(await fieldsOf({ message: 'a'.repeat(MAX_MESSAGE_LENGTH + 1) })).toEqual({
      message: `Must be at most ${MAX_MESSAGE_LENGTH} characters`,
    });
  });

  it('counts the characters after the trim: the spaces around do not count', () => {
    const padded = `  ${'a'.repeat(MAX_MESSAGE_LENGTH)}  `;

    expect(chatRequestSchema.safeParse({ message: padded }).success).toBe(true);
  });

  it.each(['', '   ', '\n\t '])('refuses the empty message %j', async (message) => {
    expect(await fieldsOf({ message })).toEqual({ message: 'Must not be empty' });
  });

  it('says Required when the message is missing', async () => {
    expect(await fieldsOf({})).toEqual({ message: 'Required' });
  });

  it.each([42, true, null, ['bonjour'], { text: 'bonjour' }])(
    'refuses a message that is not text: %j',
    async (message) => {
      expect(await fieldsOf({ message })).toEqual({ message: 'Must be a string' });
    },
  );
});

describe('chatRequestSchema: conversationId', () => {
  it('refuses an empty id', async () => {
    expect(await fieldsOf({ ...valid, conversationId: '' })).toEqual({
      conversationId: 'Must not be empty',
    });
  });

  it('refuses an id that is only spaces', async () => {
    expect(await fieldsOf({ ...valid, conversationId: '   ' })).toEqual({
      conversationId: 'Must not be empty',
    });
  });

  it('accepts 64 characters and refuses 65', async () => {
    expect(chatRequestSchema.safeParse({ ...valid, conversationId: 'a'.repeat(64) }).success).toBe(
      true,
    );
    expect(await fieldsOf({ ...valid, conversationId: 'a'.repeat(65) })).toEqual({
      conversationId: 'Must be at most 64 characters',
    });
  });

  it.each([42, true, null, { id: 'x' }])(
    'refuses an id that is not text: %j',
    async (conversationId) => {
      expect(await fieldsOf({ ...valid, conversationId })).toEqual({
        conversationId: 'Must be a string',
      });
    },
  );
});

describe('chatRequestSchema: lat and lng', () => {
  it.each([
    [-90, -180],
    [90, 180],
    [0, 0],
    [36.8065, 10.1815],
  ])('accepts lat %d with lng %d (0 is a real value)', (lat, lng) => {
    expect(chatRequestSchema.parse({ ...valid, lat, lng })).toEqual({ ...valid, lat, lng });
  });

  it.each([-90.0001, 90.0001, 200, -1000])('refuses the latitude %d', async (lat) => {
    const fields = await fieldsOf({ ...valid, lat, lng: 10 });

    expect(Object.keys(fields)).toEqual(['lat']);
    expect(fields.lat).toMatch(/^Must be at (least|most) -?90$/);
  });

  it.each([-180.0001, 180.0001, 360, -1000])('refuses the longitude %d', async (lng) => {
    const fields = await fieldsOf({ ...valid, lat: 36, lng });

    expect(Object.keys(fields)).toEqual(['lng']);
    expect(fields.lng).toMatch(/^Must be at (least|most) -?180$/);
  });

  it.each([
    ['text', '36.8'],
    ['null', null],
    ['a boolean', true],
    ['NaN', Number.NaN],
    ['Infinity', Number.POSITIVE_INFINITY],
  ])('refuses a latitude and a longitude that are %s', async (_name, value) => {
    expect(await fieldsOf({ ...valid, lat: value, lng: value })).toEqual({
      lat: 'Must be a number',
      lng: 'Must be a number',
    });
  });

  it('refuses lat without lng, and says it under lng', async () => {
    expect(await fieldsOf({ ...valid, lat: 36.8 })).toEqual({
      lng: 'lat and lng must be sent together',
    });
  });

  it('refuses lng without lat, and says it under lat', async () => {
    expect(await fieldsOf({ ...valid, lng: 10.2 })).toEqual({
      lat: 'lat and lng must be sent together',
    });
  });

  it('refuses lat 0 without lng (0 is a value, not "nothing")', async () => {
    expect(await fieldsOf({ ...valid, lat: 0 })).toEqual({
      lng: 'lat and lng must be sent together',
    });
  });

  it('accepts neither', () => {
    expect(chatRequestSchema.safeParse(valid).success).toBe(true);
  });
});

describe('chatRequestSchema: several problems', () => {
  it('reports each wrong field once, under its own name', async () => {
    expect(await fieldsOf({ conversationId: '', message: '  ', lat: 100, lng: 10 })).toEqual({
      conversationId: 'Must not be empty',
      message: 'Must not be empty',
      lat: 'Must be at most 90',
    });
  });

  it.each([null, undefined, 'bonjour', 42, ['bonjour']])(
    'refuses a body that is not an object: %j',
    async (input) => {
      expect(Object.keys(await fieldsOf(input)).length).toBeGreaterThan(0);
    },
  );
});
