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

describe('maskPersonalData: dates and times are not phone numbers', () => {
  it.each([
    '2026-12-05', // yyyy-mm-dd
    '2026.12.05',
    '05/12/2026', // dd/mm/yyyy
    '05-12-2026', // dd-mm-yyyy
    '05.12.2026', // dd.mm.yyyy
    '31-01-1999',
    '01.01.2000',
    '2026/12/05',
  ])('keeps the date %j', (date) => {
    expect(maskPersonalData(date)).toBe(date);
  });

  it.each([
    '10:30',
    '10:30:45',
    '08h30',
    '8h',
    '08.30-12.30',
    '14.30-18.00',
    '2026-12-05 10:30:45',
  ])('keeps the time or the time range %j', (time) => {
    expect(maskPersonalData(time)).toBe(time);
  });

  it.each([
    'rendez-vous le 05-12-2026 à 10:30',
    'le 2026-12-05, vers 08h30',
    'je suis dispo du 05.12.2026 au 10.12.2026',
    'disponible 08.30-12.30 et 14.30-18.00',
    'تاريخ 05/12/2026 الساعة 10:30',
  ])('keeps the dates and times inside %j', (text) => {
    expect(maskPersonalData(text)).toBe(text);
  });

  it.each([
    ['le 05-12-2026, mon numéro 22 123 456', 'le 05-12-2026, mon numéro [phone]'],
    ['rdv 05.12.2026 appelez 98.765.432', 'rdv 05.12.2026 appelez [phone]'],
    ['dispo 08.30-12.30, tel 22123456', 'dispo 08.30-12.30, tel [phone]'],
    ['22123456 le 2026-12-05 à 10:30', '[phone] le 2026-12-05 à 10:30'],
    ['+216 22 123 456 (avant le 05/12/2026)', '[phone] (avant le 05/12/2026)'],
    ['le 05-12-2026 22123456', 'le 05-12-2026 [phone]'],
  ])('masks the phone and keeps the date of %j', (text, expected) => {
    expect(maskPersonalData(text)).toBe(expected);
  });

  // A shape that is not a real date can only be a phone number: it stays masked.
  it.each([
    '2026-13-05', // month 13
    '2026-12-32', // day 32
    '32-01-2026',
    '00-12-2026',
    '05-00-2026',
    '2212-34-56',
    '2212-12-05', // a month and a day that exist, but the year is not 19xx or 20xx
    '05-12-2212',
    '2026-12.05', // two different separators
    '05.12-2026',
    '25.30-12.30', // hour 25
    '08.60-12.30', // minute 60
    '08.30-24.30',
    '22-12-34-56',
    '22-123-456',
    '2212.3456',
  ])('still masks %j (not a date)', (text) => {
    expect(maskPersonalData(text)).toBe('[phone]');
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
