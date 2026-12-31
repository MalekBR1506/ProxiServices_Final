import { authErrors, authRequestErrors, authStrings } from '@/components/auth/strings';
import i18n from '@/i18n';
import ar from '@/i18n/ar.json';
import en from '@/i18n/en.json';
import fr from '@/i18n/fr.json';
import { describeAction, loadErrorMessage, LOG_FILTERS, targetLabel } from '@/lib/admin-log';
import {
  crashMessage,
  defaultErrorMessage,
  errorMessage,
  offlineMessage,
} from '@/lib/error-messages';

// The texts of the shared components follow the current language. The components themselves are not
// rendered here (the project has no render library): these are the objects and functions they read,
// which is where every text of the auth screens, the error states and the history comes from.

afterEach(async () => {
  await i18n.changeLanguage('fr');
});

const inLanguage = (language: 'fr' | 'ar' | 'en') => i18n.changeLanguage(language);

describe('auth texts', () => {
  it('French is the word-for-word text of the screens before the translation', async () => {
    await inLanguage('fr');

    expect(authStrings.loginSubmit).toBe('Se connecter');
    expect(authStrings.strength[4]).toBe('Excellent mot de passe');
    expect(authStrings.back).toBe('Retour');
    expect(authRequestErrors.invalidCredentials).toBe('E-mail ou mot de passe incorrect.');
    expect(authErrors.password.tooShort).toBe('Au moins 8 caractères');
    expect(authErrors.name.tooLong).toBe('60 caractères au plus');
    expect(authErrors.password.tooLong).toBe(
      '72 octets au plus (une lettre accentuée compte pour 2)',
    );
  });

  it('the same objects give English, then Arabic, after a language change', async () => {
    await inLanguage('en');
    expect(authStrings.loginSubmit).toBe(en.auth.loginSubmit);
    expect(authStrings.back).toBe(en.buttons.back);
    expect(authRequestErrors.field.phone).toBe(en.auth.requestErrors.field.phone);

    await inLanguage('ar');
    expect(authStrings.loginSubmit).toBe(ar.auth.loginSubmit);
    expect(authStrings.logoutCancel).toBe(ar.buttons.cancel);
    expect(authRequestErrors.network).toBe(ar.errors.network);
  });

  it('keeps what does not change with the language: the brand and the dialling code', async () => {
    for (const language of ['fr', 'en', 'ar'] as const) {
      await inLanguage(language);
      expect(authStrings.logo).toBe('ProxiService');
      expect(authStrings.phonePrefix).toBe('+216');
    }
  });

  it('puts the limit of the rule in the message, with the plural of the language', async () => {
    await inLanguage('en');
    expect(authErrors.name.tooShort).toBe('At least 2 characters');
    expect(authErrors.email.tooLong).toBe('254 characters at most');

    await inLanguage('ar');
    // Arabic: 2 = dual, 8 = few (3 to 10), 60 = many (11 to 99), 254 = many (54 after 200).
    expect(authErrors.name.tooShort).toBe('على الأقل حرفان');
    expect(authErrors.password.tooShort).toBe('على الأقل 8 أحرف');
    expect(authErrors.name.tooLong).toBe('60 حرفًا على الأكثر');
    expect(authErrors.email.tooLong).toBe('254 حرفًا على الأكثر');
  });

  it('has a text for every validation code, in the three languages', async () => {
    for (const language of ['fr', 'en', 'ar'] as const) {
      await inLanguage(language);
      for (const group of Object.values(authErrors)) {
        for (const text of Object.values(group)) {
          expect(text.trim()).not.toBe('');
          expect(text).not.toMatch(/^auth\./);
          expect(text).not.toContain('{{');
        }
      }
    }
  });
});

describe('error texts', () => {
  it('the error of a code, the generic one, the offline and crash texts follow the language', async () => {
    await inLanguage('fr');
    expect(errorMessage('NETWORK_ERROR')).toBe(fr.errors.network);

    await inLanguage('en');
    expect(errorMessage('NETWORK_ERROR')).toBe(en.errors.network);
    expect(errorMessage('RATE_LIMITED')).toBe(en.errors.rateLimited);
    expect(errorMessage('SOMETHING_NEW')).toBe('Something went wrong.');
    expect(defaultErrorMessage()).toBe(en.errors.generic);
    expect(offlineMessage()).toBe(en.errors.offline);

    await inLanguage('ar');
    expect(errorMessage('NETWORK_ERROR')).toBe(ar.errors.network);
    expect(crashMessage()).toBe(ar.errors.crashMessage);
  });
});

describe('admin history texts', () => {
  it('labels, targets and load errors follow the language', async () => {
    await inLanguage('fr');
    expect(describeAction('PROVIDER_APPROVED').label).toBe('Approuvé');
    expect(LOG_FILTERS.map((entry) => i18n.t(entry.labelKey))).toEqual([
      'Tout',
      'Artisans',
      'Signalements',
      'Chatbot',
    ]);

    await inLanguage('en');
    expect(describeAction('PROVIDER_APPROVED').label).toBe('Approved');
    expect(targetLabel({ targetType: 'REPORT', targetName: null })).toBe('Report');
    expect(loadErrorMessage('FORBIDDEN')).toBe(en.admin.history.loadErrors.forbidden);

    await inLanguage('ar');
    expect(describeAction('PROVIDER_SUSPENDED').label).toBe(ar.admin.history.actions.suspended);
    // A provider that has a name keeps its name, whatever the language.
    expect(targetLabel({ targetType: 'PROVIDER', targetName: 'Ali' })).toBe('Ali');
    expect(targetLabel({ targetType: 'PROVIDER', targetName: null })).toBe(
      ar.admin.history.targets.providerDeleted,
    );
  });
});
