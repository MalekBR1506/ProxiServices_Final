import { liveTexts } from '@/i18n/live';

import {
  EMAIL_MAX,
  NAME_MAX,
  NAME_MIN,
  PASSWORD_MAX_BYTES,
  PASSWORD_MIN,
  type EmailError,
  type NameError,
  type PasswordError,
  type PhoneError,
} from './validation';

// The texts of the auth screens. They live in the dictionaries (src/i18n/*.json, group "auth");
// these objects read the current language each time a text is used, so they keep the same shape
// for the screens and the tests. A component that shows them calls useTranslation() so it renders
// again when the language changes.

const texts = liveTexts({
  back: 'buttons.back',
  registerTitle: 'auth.registerTitle',
  registerLead: 'auth.registerLead',
  roleGroup: 'auth.roleGroup',
  roleClient: 'auth.roleClient',
  roleProvider: 'auth.roleProvider',
  nameLabel: 'auth.nameLabel',
  namePlaceholder: 'auth.namePlaceholder',
  emailLabel: 'auth.emailLabel',
  emailPlaceholder: 'auth.emailPlaceholder',
  phoneLabel: 'auth.phoneLabel',
  phonePlaceholder: 'auth.phonePlaceholder',
  passwordLabel: 'auth.passwordLabel',
  passwordPlaceholder: 'auth.passwordPlaceholder',
  showPassword: 'auth.showPassword',
  hidePassword: 'auth.hidePassword',
  registerSubmit: 'auth.registerSubmit',
  loginTitle: 'auth.loginTitle',
  loginLead: 'auth.loginLead',
  loginPasswordPlaceholder: 'auth.loginPasswordPlaceholder',
  loginSubmit: 'auth.loginSubmit',
  loginNoAccount: 'auth.loginNoAccount',
  loginCreateAccount: 'auth.loginCreateAccount',
  registerWelcome: 'auth.registerWelcome',
  profileTitle: 'auth.profileTitle',
  logout: 'auth.logout',
  logoutTitle: 'auth.logoutTitle',
  logoutText: 'auth.logoutText',
  logoutCancel: 'buttons.cancel',
  close: 'buttons.close',
});

// The brand name and the Tunisian dialling code are the same in every language.
export const authStrings = Object.assign(texts, {
  logo: 'ProxiService',
  phonePrefix: '+216',
  strength: liveTexts({
    1: 'auth.strength.1',
    2: 'auth.strength.2',
    3: 'auth.strength.3',
    4: 'auth.strength.4',
  }),
});

// The countdown of a code sent by email (CodeTimer).
export const codeTimerStrings = {
  validFor: (clock: string) => `Code valable encore ${clock}`,
  expired: 'Ce code a expiré',
  slow: 'Vérifiez l’adresse ou vos spams.',
} as const;

export const passwordFieldStrings = {
  confirmLabel: 'Confirmer le mot de passe',
  mismatch: 'Les deux mots de passe ne correspondent pas',
  same: 'Choisissez un mot de passe différent',
} as const;

// The "forgot password" screen: email, code, new password.
export const resetStrings = {
  link: 'Mot de passe oublié ?',
  emailTitle: 'Mot de passe oublié',
  emailLead: 'Entrez votre e-mail : nous vous envoyons un code à 6 chiffres.',
  sendCode: 'Envoyer le code',
  codeTitle: 'Entrez le code',
  codeLead: 'Si un compte existe pour cette adresse, un code vient de lui être envoyé à :',
  changeEmail: 'Ce n’est pas mon adresse ? Modifier',
  codeLabel: 'Code à 6 chiffres',
  continue: 'Continuer',
  incomplete: 'Entrez les 6 chiffres du code',
  invalidCode: 'Code incorrect ou expiré. Vérifiez-le ou demandez-en un nouveau.',
  resend: 'Renvoyer le code',
  resendIn: (seconds: number) => `Renvoyer le code dans ${seconds} s`,
  resent: 'Si un compte existe, un nouveau code a été envoyé.',
  tooMany: 'Trop d’essais. Réessayez dans quelques minutes.',
  passwordTitle: 'Nouveau mot de passe',
  passwordLead: 'Choisissez-le, puis vous serez connecté.',
  passwordLabel: 'Nouveau mot de passe',
  save: 'Enregistrer',
  done: 'Mot de passe modifié.',
} as const;

// The "change password" screen, opened from the Profil / Compte tab.
export const changeStrings = {
  link: 'Changer le mot de passe',
  title: 'Changer le mot de passe',
  lead: 'Vos autres appareils seront déconnectés.',
  currentLabel: 'Mot de passe actuel',
  currentRequired: 'Entrez votre mot de passe actuel',
  newLabel: 'Nouveau mot de passe',
  save: 'Enregistrer',
  done: 'Mot de passe modifié.',
  wrongPassword: 'Mot de passe actuel incorrect',
  tooMany: 'Trop d’essais. Réessayez dans quelques minutes.',
} as const;

// The code screen shown until the email is verified (app/(verify)/verify-email.tsx).
export const verifyStrings = {
  title: 'Vérifiez votre e-mail',
  text: 'Entrez le code à 6 chiffres envoyé à :',
  providerNote: 'Votre profil artisan pourra être validé une fois votre e-mail vérifié.',
  codeLabel: 'Code de vérification',
  logout: 'Se déconnecter',
  submit: 'Vérifier',
  resend: 'Renvoyer le code',
  resendIn: (seconds: number) => `Renvoyer le code dans ${seconds} s`,
  resent: 'Un nouveau code vous a été envoyé.',
  verified: 'E-mail vérifié. Merci !',
  incomplete: 'Entrez les 6 chiffres du code',
  invalidCode: 'Code incorrect ou expiré. Vérifiez-le ou demandez-en un nouveau.',
  tooMany: 'Trop d’essais. Réessayez dans quelques minutes.',
} as const;

// Texts for what the server or the network answers (chosen from the error code, never from the
// English message of the API).
export const authRequestErrors = Object.assign(
  liveTexts({
    invalidCredentials: 'auth.requestErrors.invalidCredentials',
    emailTaken: 'auth.requestErrors.emailTaken',
    network: 'errors.network',
    suspended: 'auth.requestErrors.suspended',
    generic: 'auth.requestErrors.generic',
  }),
  {
    // A field the server refused (VALIDATION_ERROR) although the screen's own checks accepted it.
    field: liveTexts({
      name: 'auth.requestErrors.field.name',
      email: 'auth.requestErrors.field.email',
      phone: 'auth.requestErrors.field.phone',
      password: 'auth.requestErrors.field.password',
    }),
  },
);

// The messages under the fields. The limits come from validation.ts, so a message and its rule
// cannot disagree; "count" picks the plural form of the language (Arabic has six).
export const authErrors = {
  name: liveTexts({
    required: 'auth.errors.nameRequired',
    tooShort: ['auth.errors.minChars', { count: NAME_MIN }],
    tooLong: ['auth.errors.maxChars', { count: NAME_MAX }],
  }) satisfies Record<NameError, string>,
  email: liveTexts({
    required: 'auth.errors.emailRequired',
    tooLong: ['auth.errors.maxChars', { count: EMAIL_MAX }],
    invalid: 'auth.errors.emailInvalid',
  }) satisfies Record<EmailError, string>,
  phone: liveTexts({
    required: 'auth.errors.phoneRequired',
    invalid: 'auth.errors.phoneInvalid',
  }) satisfies Record<PhoneError, string>,
  password: liveTexts({
    required: 'auth.errors.passwordRequired',
    tooShort: ['auth.errors.minChars', { count: PASSWORD_MIN }],
    noLetter: 'auth.errors.passwordNoLetter',
    noDigit: 'auth.errors.passwordNoDigit',
    tooLong: ['auth.errors.maxBytes', { count: PASSWORD_MAX_BYTES }],
  }) satisfies Record<PasswordError, string>,
};
