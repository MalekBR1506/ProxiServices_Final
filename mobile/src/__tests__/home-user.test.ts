import { firstNameOf, greetingText } from '@/components/home/user';

describe('firstNameOf', () => {
  it('gives the first word of the name of the logged-in user', () => {
    expect(firstNameOf({ name: 'Rania Bouali' })).toBe('Rania');
    expect(firstNameOf({ name: '  Sami   Ben Ali ' })).toBe('Sami');
    expect(firstNameOf({ name: 'Imen' })).toBe('Imen');
  });

  it('keeps an Arabic name', () => {
    expect(firstNameOf({ name: 'رانية بوعلي' })).toBe('رانية');
  });

  it('is empty when nobody is logged in or the name is empty', () => {
    expect(firstNameOf(null)).toBe('');
    expect(firstNameOf({ name: '   ' })).toBe('');
  });

  it('follows the user: another user, another first name', () => {
    expect(firstNameOf({ name: 'Rania Bouali' })).not.toBe(firstNameOf({ name: 'Malek Ben' }));
  });
});

describe('greetingText', () => {
  it('writes the greeting and the name', () => {
    expect(greetingText('Bonjour', 'Rania')).toBe('Bonjour Rania');
    expect(greetingText('مرحبًا', 'رانية')).toBe('مرحبًا رانية');
  });

  it('writes only the greeting when there is no name, never a name that is not the user', () => {
    expect(greetingText('Hello', '')).toBe('Hello');
  });
});
