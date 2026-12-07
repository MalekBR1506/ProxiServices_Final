import { authStrings } from '@/components/auth/strings';
import { passwordStrength } from '@/components/auth/validation';

// The password fields of login and register use the show / hide button of the UI kit TextField
// (secure). The screen reader reads the label of the button, so these texts are part of the screens.

describe('show and hide password labels', () => {
  it('are the texts of the task', () => {
    expect(authStrings.showPassword).toBe('Afficher le mot de passe');
    expect(authStrings.hidePassword).toBe('Masquer le mot de passe');
  });

  it('are different, so a screen reader tells the two states apart', () => {
    expect(authStrings.showPassword).not.toBe(authStrings.hidePassword);
  });
});

describe('strength bar of the register screen', () => {
  it('has a text for each of the four filled segments', () => {
    expect(Object.keys(authStrings.strength)).toEqual(['1', '2', '3', '4']);
    expect(new Set(Object.values(authStrings.strength)).size).toBe(4);
  });

  it('fills one segment for a refused password, then more as it gets better', () => {
    expect(passwordStrength('abc')).toBe(1);
    expect(passwordStrength('abcdefg1')).toBe(2);
    expect(passwordStrength('abcdefghijk1')).toBe(3);
    expect(passwordStrength('Abcdefghijk1!')).toBe(4);
  });

  it('shows nothing while the field is empty', () => {
    expect(passwordStrength('')).toBe(0);
  });
});
