import { describe, expect, it } from 'vitest';

import { maskPersonalData } from '../../lib/chatbot/privacy';

describe('maskPersonalData: phone numbers', () => {
  it.each([
    '22123456',
    '22 123 456',
    '22.123.456',
    '22-123-456',
    '2212 3456',
    '+21622123456',
    '+216 22 123 456',
    '+216-22-123-456',
    '00216 22123456',
    '216 22 123 456',
    '98765432',
    '72123456',
    '٢٢١٢٣٤٥٦', // Arabic-Indic digits
    '٢٢ ١٢٣ ٤٥٦',
  ])('masks the number %j', (phone) => {
    expect(maskPersonalData(phone)).toBe('[phone]');
  });

  it.each([
    ['Appelez-moi au 22 123 456 svp', 'Appelez-moi au [phone] svp'],
    ['numéro: +216 98 765 432.', 'numéro: [phone].'],
    ['نمرتي 22123456 عيطلي', 'نمرتي [phone] عيطلي'],
    ['3andi fuite, 9aali 55-123-456 w 98765432', '3andi fuite, 9aali [phone] w [phone]'],
    ['(22123456)', '([phone])'],
  ])('masks the number inside %j', (text, expected) => {
    expect(maskPersonalData(text)).toBe(expected);
  });

  it('masks a number that starts with 0 or 1 too (it is a privacy filter, not a phone validator)', () => {
    expect(maskPersonalData('01234567')).toBe('[phone]');
  });

  it.each([
    'robinet qui fuit depuis 3 jours',
    'il y a 12 prises et 3 lampes',
    'budget 150 dt, pas plus de 1500',
    'code postal 1002',
    'un numéro de 7 chiffres 2212345',
    'un numéro trop long 221234567', // 9 digits
    'un numéro trop long 2212345678901234',
    'à 8h30',
    '',
  ])('does not touch %j', (text) => {
    expect(maskPersonalData(text)).toBe(text);
  });

  it('keeps the digits of a number that is too long (it is not a phone number of ours)', () => {
    expect(maskPersonalData('ref 1234567890')).toBe('ref 1234567890');
  });
});

describe('maskPersonalData: e-mails', () => {
  it.each([
    'amine@proxiservice.tn',
    'Amine.Gharbi+test@Example.COM',
    'a_b-c%d@mail.co.uk',
    'user12345678@gmail.com',
    'محمد@example.tn',
  ])('masks the address %j', (email) => {
    expect(maskPersonalData(email)).toBe('[email]');
  });

  it('masks an address inside a sentence and keeps the rest', () => {
    expect(maskPersonalData('écrivez à amine@proxiservice.tn, merci')).toBe(
      'écrivez à [email], merci',
    );
  });

  it('masks an address that contains 8 digits as ONE e-mail (not an e-mail and a phone)', () => {
    expect(maskPersonalData('mon mail user22123456@gmail.com')).toBe('mon mail [email]');
  });

  it.each(['rendez-vous @ 10h', 'twitter: @amine', 'a@b', 'pas de mail ici'])(
    'does not touch %j',
    (text) => {
      expect(maskPersonalData(text)).toBe(text);
    },
  );
});

describe('maskPersonalData: both, and the rest of the text', () => {
  it('masks every phone number and every e-mail of a message', () => {
    const masked = maskPersonalData('Tel 22 123 456 ou 98.765.432, mail a.b@c.tn ou x@y.fr');

    expect(masked).toBe('Tel [phone] ou [phone], mail [email] ou [email]');
  });

  it('is idempotent: masking a masked text changes nothing', () => {
    const once = maskPersonalData('22123456 et a@b.tn');

    expect(maskPersonalData(once)).toBe(once);
  });

  it('leaves names and addresses alone (they are not removed, see docs/chatbot.md)', () => {
    const text = 'Je suis Amine Gharbi, 12 rue de la Liberté, Ben Arous';

    expect(maskPersonalData(text)).toBe(text);
  });

  it('keeps the text of the examples of the prompt as it is', () => {
    for (const text of [
      '3andi mochkla fil robinet',
      'الضو يقطع كل شوية في الدار',
      'Ça sent le gaz',
    ]) {
      expect(maskPersonalData(text)).toBe(text);
    }
  });
});
