import i18n from '@/i18n';
import { confirmError, passwordsMatch, shownConfirmError } from '@/components/auth/password-reset';
import { passwordFieldStrings } from '@/components/auth/strings';

afterEach(async () => {
  await i18n.changeLanguage('fr');
});

describe('the confirmation of the password', () => {
  it('matches only when both typings are the same, letter for letter', () => {
    expect(passwordsMatch('Demo1234', 'Demo1234')).toBe(true);
    expect(passwordsMatch('Demo1234', 'demo1234')).toBe(false);
    expect(passwordsMatch('Demo1234', 'Demo1234 ')).toBe(false);
  });

  it('does not match while the second field is empty and a password was typed', () => {
    expect(passwordsMatch('Demo1234', '')).toBe(false);
    expect(passwordsMatch('', '')).toBe(true);
  });

  it('shows no message before the field is left, even if the typings differ', () => {
    expect(shownConfirmError('Demo1234', 'Dem', false)).toBeUndefined();
    expect(shownConfirmError('Demo1234', '', false)).toBeUndefined();
  });

  it('shows the message once the field is left, and hides it when they become the same', () => {
    expect(shownConfirmError('Demo1234', 'Dem', true)).toBe(passwordFieldStrings.mismatch);
    expect(shownConfirmError('Demo1234', 'Demo1234', true)).toBeUndefined();
  });

  it('uses the same text as confirmError', () => {
    expect(shownConfirmError('a1', 'b2', true)).toBe(confirmError('a1', 'b2'));
  });

  it('says "Les mots de passe ne correspondent pas" in French', () => {
    expect(passwordFieldStrings.mismatch).toBe('Les mots de passe ne correspondent pas');
    expect(passwordFieldStrings.confirmLabel).toBe('Confirmer le mot de passe');
  });

  it('follows the language of the app: English and Arabic', async () => {
    await i18n.changeLanguage('en');
    expect(passwordFieldStrings.mismatch).toBe('The passwords do not match');
    expect(passwordFieldStrings.confirmLabel).toBe('Confirm password');
    await i18n.changeLanguage('ar');
    expect(passwordFieldStrings.mismatch).toBe('كلمتا المرور غير متطابقتين');
    expect(passwordFieldStrings.confirmLabel).toMatch(/[؀-ۿ]/);
  });
});
