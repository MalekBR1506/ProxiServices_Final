import { describe, expect, it } from 'vitest';

import { validationError } from '../../lib/api-error';
import { loginSchema, MAX_PASSWORD_BYTES, registerSchema } from '../../lib/validation/auth';

const valid = {
  name: 'Amine Gharbi',
  email: 'client@proxiservice.tn',
  phone: '+21622123456',
  password: 'Demo1234',
  role: 'CLIENT',
  acceptTerms: true,
};

// The `fields` of the error response for an input that must be refused (the contract shape).
async function fieldsOf(schema: typeof registerSchema | typeof loginSchema, input: unknown) {
  const result = schema.safeParse(input);
  if (result.success) throw new Error('the input was accepted but must be refused');
  const response = validationError(result.error);
  expect(response.status).toBe(400);
  const body = await response.json();
  expect(body.error.code).toBe('VALIDATION_ERROR');
  return body.error.fields as Record<string, string>;
}

describe('registerSchema: valid input', () => {
  it('accepts a client and a provider', () => {
    expect(registerSchema.parse(valid)).toEqual(valid);
    expect(registerSchema.parse({ ...valid, role: 'PROVIDER' }).role).toBe('PROVIDER');
  });

  it('accepts the demo password of the seed', () => {
    expect(registerSchema.safeParse({ ...valid, password: 'Demo1234' }).success).toBe(true);
  });

  it('trims the name and the email, and lowercases the email', () => {
    const parsed = registerSchema.parse({
      ...valid,
      name: '  Amine Gharbi  ',
      email: '  Client@ProxiService.TN ',
    });

    expect(parsed.name).toBe('Amine Gharbi');
    expect(parsed.email).toBe('client@proxiservice.tn');
  });

  it.each([
    '22123456',
    '+21622123456',
    '+216 22 123 456',
    '22 123 456',
    '22.123.456',
    '22-123-456',
    '  +216 22123456  ',
    '98765432',
    '72123456',
    '50123456',
  ])('accepts the phone %j and writes it as +216 and 8 digits', (phone) => {
    const parsed = registerSchema.parse({ ...valid, phone });

    expect(parsed.phone).toBe(`+216${phone.replaceAll(/[\s.+-]/g, '').slice(-8)}`);
    expect(parsed.phone).toMatch(/^\+216[2-9]\d{7}$/);
  });

  it('accepts names of 2 and of 60 characters', () => {
    expect(registerSchema.safeParse({ ...valid, name: 'Li' }).success).toBe(true);
    expect(registerSchema.safeParse({ ...valid, name: 'x'.repeat(60) }).success).toBe(true);
  });

  it('keeps the spaces of a password (it is not trimmed)', () => {
    expect(registerSchema.parse({ ...valid, password: ' abc12345 ' }).password).toBe(' abc12345 ');
  });

  it('accepts a password of exactly 72 bytes, also with accents and Arabic letters', () => {
    expect(MAX_PASSWORD_BYTES).toBe(72);
    expect(registerSchema.safeParse({ ...valid, password: `${'a'.repeat(71)}1` }).success).toBe(
      true,
    );
    // 35 x "é" (2 bytes each) + "a1" = 72 bytes.
    expect(registerSchema.safeParse({ ...valid, password: `${'é'.repeat(35)}a1` }).success).toBe(
      true,
    );
    expect(registerSchema.safeParse({ ...valid, password: 'كلمةالسر1' }).success).toBe(true);
  });

  it('accepts a password with an Arabic-Indic digit', () => {
    expect(registerSchema.safeParse({ ...valid, password: 'password٣' }).success).toBe(true);
  });

  it('removes unknown fields instead of accepting them', () => {
    const parsed = registerSchema.parse({
      ...valid,
      id: 'cm-hacker',
      passwordHash: 'x',
      isAdmin: true,
      createdAt: '2020-01-01',
    });

    expect(Object.keys(parsed).sort()).toEqual([
      'acceptTerms',
      'email',
      'name',
      'password',
      'phone',
      'role',
    ]);
  });
});

describe('registerSchema: invalid input', () => {
  it('reports every missing field as Required', async () => {
    expect(await fieldsOf(registerSchema, {})).toEqual({
      name: 'Required',
      email: 'Required',
      phone: 'Required',
      password: 'Required',
      role: 'Required',
      acceptTerms: 'Required',
    });
  });

  it.each([null, 'text', 42, [], true])('refuses a body that is not an object (%j)', (body) => {
    expect(registerSchema.safeParse(body).success).toBe(false);
  });

  it.each([
    ['too short', 'A', 'Must be at least 2 characters'],
    ['only spaces', '    ', 'Must be at least 2 characters'],
    ['empty', '', 'Must be at least 2 characters'],
    ['too long', 'x'.repeat(61), 'Must be at most 60 characters'],
    ['a number', 123, 'Must be a string'],
  ])('refuses a name that is %s', async (_label, name, message) => {
    expect(await fieldsOf(registerSchema, { ...valid, name })).toEqual({ name: message });
  });

  it.each([
    ['no @', 'client.proxiservice.tn'],
    ['no domain', 'client@'],
    ['no local part', '@proxiservice.tn'],
    ['spaces inside', 'cli ent@proxiservice.tn'],
    ['empty', ''],
    ['only spaces', '   '],
  ])('refuses an email with %s', async (_label, email) => {
    expect(await fieldsOf(registerSchema, { ...valid, email })).toEqual({
      email: 'Must be a valid email address',
    });
  });

  it('refuses an email longer than 254 characters', async () => {
    const email = `${'a'.repeat(250)}@example.tn`;

    expect((await fieldsOf(registerSchema, { ...valid, email })).email).toBe(
      'Must be at most 254 characters',
    );
  });

  it.each([
    ['7 digits', '2212345'],
    ['9 digits', '221234567'],
    ['starting with 1', '12345678'],
    ['starting with 0', '02123456'],
    ['letters', 'abcdefgh'],
    ['a letter among the digits', '22 123 45a'],
    ['another country code', '+33221234567'],
    ['+216 with 7 digits', '+2162212345'],
    ['+216 twice', '+216+21622123456'],
    ['empty', ''],
  ])('refuses a phone with %s', async (_label, phone) => {
    const fields = await fieldsOf(registerSchema, { ...valid, phone });

    expect(Object.keys(fields)).toEqual(['phone']);
    expect(fields.phone).toMatch(/^Must be a Tunisian phone number/);
  });

  it.each([
    ['7 characters', 'Abcdef1', 'Must be at least 8 characters'],
    ['short with no letter', '12', 'Must be at least 8 characters'],
    ['no digit', 'Abcdefgh', 'Must contain at least one digit'],
    ['no letter', '12345678', 'Must contain at least one letter'],
    ['only symbols', '!!!!!!!!', 'Must contain at least one letter'],
    ['empty', '', 'Must be at least 8 characters'],
    ['a number', 12345678, 'Must be a string'],
  ])('refuses a password with %s', async (_label, password, message) => {
    expect(await fieldsOf(registerSchema, { ...valid, password })).toEqual({ password: message });
  });

  it('refuses a password of 73 bytes', async () => {
    const fields = await fieldsOf(registerSchema, { ...valid, password: `${'a'.repeat(72)}1` });

    expect(fields).toEqual({ password: expect.stringMatching(/^Must be at most 72 bytes/) });
  });

  it('counts bytes, not characters: 37 accented letters are 74 bytes', async () => {
    const password = `${'é'.repeat(36)}a1`; // 36 x 2 + 2 = 74 bytes, but only 38 characters

    expect(password.length).toBeLessThan(72);
    expect((await fieldsOf(registerSchema, { ...valid, password })).password).toMatch(
      /^Must be at most 72 bytes/,
    );
  });

  it.each([
    ['ADMIN', 'Must be CLIENT or PROVIDER'],
    ['client', 'Must be CLIENT or PROVIDER'],
    ['', 'Must be CLIENT or PROVIDER'],
    [1, 'Must be CLIENT or PROVIDER'],
    [undefined, 'Required'],
  ])('refuses the role %j', async (role, message) => {
    expect(await fieldsOf(registerSchema, { ...valid, role })).toEqual({ role: message });
  });

  it('reports only the fields that are wrong, one message each (the first problem)', async () => {
    const fields = await fieldsOf(registerSchema, {
      ...valid,
      name: 'A',
      password: '12',
      role: 'ADMIN',
    });

    expect(fields).toEqual({
      name: 'Must be at least 2 characters',
      password: 'Must be at least 8 characters',
      role: 'Must be CLIENT or PROVIDER',
    });
  });
});

describe('loginSchema', () => {
  const login = { email: 'client@proxiservice.tn', password: 'Demo1234' };

  it('accepts an email and a password, and normalises the email', () => {
    expect(loginSchema.parse(login)).toEqual(login);
    expect(loginSchema.parse({ ...login, email: ' Client@ProxiService.TN ' }).email).toBe(
      'client@proxiservice.tn',
    );
  });

  it('does not repeat the register rules: any non-empty password is accepted', () => {
    expect(loginSchema.safeParse({ ...login, password: 'x' }).success).toBe(true);
    expect(loginSchema.safeParse({ ...login, password: '12345678' }).success).toBe(true);
  });

  it('keeps the spaces of the password', () => {
    expect(loginSchema.parse({ ...login, password: ' pass ' }).password).toBe(' pass ');
  });

  it('removes unknown fields', () => {
    expect(
      Object.keys(loginSchema.parse({ ...login, role: 'PROVIDER', passwordHash: 'x' })).sort(),
    ).toEqual(['email', 'password']);
  });

  it('reports missing fields as Required', async () => {
    expect(await fieldsOf(loginSchema, {})).toEqual({ email: 'Required', password: 'Required' });
  });

  it('refuses an empty password', async () => {
    expect(await fieldsOf(loginSchema, { ...login, password: '' })).toEqual({
      password: 'Required',
    });
  });

  it('refuses an invalid email', async () => {
    expect(await fieldsOf(loginSchema, { ...login, email: 'nope' })).toEqual({
      email: 'Must be a valid email address',
    });
  });

  it('refuses a password of 73 bytes (bcrypt would cut it)', async () => {
    expect(await fieldsOf(loginSchema, { ...login, password: 'a'.repeat(73) })).toEqual({
      password: 'Must be at most 72 bytes',
    });
  });

  it.each([null, 'text', 42, []])('refuses a body that is not an object (%j)', (body) => {
    expect(loginSchema.safeParse(body).success).toBe(false);
  });
});

describe('validationError with these schemas (contract shape)', () => {
  it('answers 400 with { error: { code, message, fields } }', async () => {
    const result = registerSchema.safeParse({ ...valid, email: 'nope', password: 'short' });
    if (result.success) throw new Error('must fail');

    const response = validationError(result.error);

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Some fields are invalid.',
        fields: {
          email: 'Must be a valid email address',
          password: 'Must be at least 8 characters',
        },
      },
    });
  });
});

describe('registerSchema: acceptTerms', () => {
  it('is required', async () => {
    const { acceptTerms, ...withoutTerms } = valid;
    expect(acceptTerms).toBe(true);

    expect(await fieldsOf(registerSchema, withoutTerms)).toEqual({ acceptTerms: 'Required' });
  });

  it.each([false, 'true', 1, null])('refuses %j: only true is accepted', async (value) => {
    expect(await fieldsOf(registerSchema, { ...valid, acceptTerms: value })).toEqual({
      acceptTerms: 'You must accept the terms and the privacy policy',
    });
  });
});
