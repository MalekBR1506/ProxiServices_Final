import {
  byteLength,
  hasErrors,
  passwordStrength,
  validateEmail,
  validateName,
  validatePassword,
  validatePhone,
  validateRegister,
} from '@/components/auth/validation';

describe('validateName', () => {
  it('accepts 2 to 60 characters, ignoring the spaces around', () => {
    expect(validateName('Li')).toBeNull();
    expect(validateName('  Amine Gharbi  ')).toBeNull();
    expect(validateName('x'.repeat(60))).toBeNull();
  });

  it('refuses an empty, a too short and a too long name', () => {
    expect(validateName('')).toBe('required');
    expect(validateName('   ')).toBe('required');
    expect(validateName('A')).toBe('tooShort');
    expect(validateName(' A ')).toBe('tooShort');
    expect(validateName('x'.repeat(61))).toBe('tooLong');
  });

  it('accepts Arabic names', () => {
    expect(validateName('أمين الغربي')).toBeNull();
  });
});

describe('validateEmail', () => {
  it.each(['client@proxiservice.tn', '  Client@ProxiService.TN ', 'a.b+c@mail.example.com'])(
    'accepts %j',
    (email) => {
      expect(validateEmail(email)).toBeNull();
    },
  );

  it.each(['client', 'client@', '@proxiservice.tn', 'client@proxiservice', 'cli ent@mail.tn'])(
    'refuses %j',
    (email) => {
      expect(validateEmail(email)).toBe('invalid');
    },
  );

  it('refuses an empty email and one longer than 254 characters', () => {
    expect(validateEmail('')).toBe('required');
    expect(validateEmail('   ')).toBe('required');
    expect(validateEmail(`${'a'.repeat(250)}@mail.tn`)).toBe('tooLong');
  });
});

describe('validatePhone', () => {
  it.each([
    '22123456',
    '22 123 456',
    '22.123.456',
    '22-123-456',
    '+21622123456',
    '+216 22 123 456',
    '98765432',
    '50123456',
  ])('accepts %j', (phone) => {
    expect(validatePhone(phone)).toBeNull();
  });

  it.each([
    '1234567', // 7 digits
    '221234567', // 9 digits
    '12345678', // starts with 1
    '02123456', // starts with 0
    '+3312345678', // not a Tunisian prefix
    '22 12 34',
    'abcdefgh',
    '+216 1234567',
  ])('refuses %j', (phone) => {
    expect(validatePhone(phone)).toBe('invalid');
  });

  it('asks for a number when the field is empty', () => {
    expect(validatePhone('')).toBe('required');
    expect(validatePhone('  ')).toBe('required');
  });
});

describe('validatePassword', () => {
  it('accepts 8 characters with a letter and a digit (the demo password)', () => {
    expect(validatePassword('Demo1234')).toBeNull();
    expect(validatePassword('abcdefg1')).toBeNull();
  });

  it('keeps the spaces: it is not trimmed', () => {
    expect(validatePassword(' abc123 ')).toBeNull();
    expect(validatePassword('abc 12')).toBe('tooShort');
  });

  it('refuses an empty and a too short password', () => {
    expect(validatePassword('')).toBe('required');
    expect(validatePassword('abc123')).toBe('tooShort');
    expect(validatePassword('Abcde12')).toBe('tooShort');
  });

  it('needs a letter and a digit', () => {
    expect(validatePassword('12345678')).toBe('noLetter');
    expect(validatePassword('abcdefgh')).toBe('noDigit');
  });

  it('accepts Arabic letters and Arabic-Indic digits as letters and digits', () => {
    expect(validatePassword('كلمةالسر١٢٣')).toBeNull();
  });

  it('counts bytes, not characters: 72 bytes at most', () => {
    expect(validatePassword(`${'a'.repeat(71)}1`)).toBeNull();
    expect(validatePassword(`${'a'.repeat(72)}1`)).toBe('tooLong');
    // 36 accented letters are 72 bytes; with a digit they are 73.
    expect(byteLength('é'.repeat(36))).toBe(72);
    expect(validatePassword(`${'é'.repeat(35)}12`)).toBeNull();
    expect(validatePassword(`${'é'.repeat(36)}1`)).toBe('tooLong');
  });
});

describe('passwordStrength', () => {
  it('is 0 for nothing and 1 for a password the server refuses', () => {
    expect(passwordStrength('')).toBe(0);
    expect(passwordStrength('abc')).toBe(1);
    expect(passwordStrength('12345678')).toBe(1);
    expect(passwordStrength('abcdefgh')).toBe(1);
  });

  it('is 2 for a password the server accepts', () => {
    expect(passwordStrength('abcdefg1')).toBe(2);
  });

  it('adds a point for 12 characters and a point for mixed case or a symbol', () => {
    expect(passwordStrength('Demo1234')).toBe(3);
    expect(passwordStrength('abcdefghijk1')).toBe(3);
    expect(passwordStrength('abcdefg1!')).toBe(3);
    expect(passwordStrength('Abcdefghijk1')).toBe(4);
    expect(passwordStrength('abcdefghij1!')).toBe(4);
  });
});

describe('validateRegister', () => {
  const valid = {
    name: 'Amine Gharbi',
    email: 'client@proxiservice.tn',
    phone: '22 123 456',
    password: 'Demo1234',
  };

  it('has no error for a valid form', () => {
    const errors = validateRegister(valid);
    expect(errors).toEqual({ name: null, email: null, phone: null, password: null });
    expect(hasErrors(errors)).toBe(false);
  });

  it('reports each field on its own', () => {
    const errors = validateRegister({ name: 'A', email: 'nope', phone: '1234', password: '' });
    expect(errors).toEqual({
      name: 'tooShort',
      email: 'invalid',
      phone: 'invalid',
      password: 'required',
    });
    expect(hasErrors(errors)).toBe(true);
  });
});
