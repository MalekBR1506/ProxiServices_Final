import type { EmailError, NameError, PasswordError, PhoneError } from './validation';

// French texts of the auth screens. There is no i18n setup yet (mobile/src/i18n/ is planned), so the
// texts live in this one file. When i18n lands, each entry becomes a key in fr.json, ar.json, en.json.

export const authStrings = {
  back: 'Retour',
  registerTitle: 'Créer votre compte',
  registerLead: 'Vous cherchez un artisan, ou vous en êtes un ?',
  roleGroup: 'Je veux',
  roleClient: 'Je cherche un artisan',
  roleProvider: 'Je suis artisan',
  nameLabel: 'Nom complet',
  namePlaceholder: 'Votre nom',
  emailLabel: 'E-mail',
  emailPlaceholder: 'vous@exemple.tn',
  phoneLabel: 'Téléphone',
  phonePlaceholder: '22 123 456',
  phonePrefix: '+216',
  passwordLabel: 'Mot de passe',
  passwordPlaceholder: '8 caractères, une lettre et un chiffre',
  showPassword: 'Afficher le mot de passe',
  hidePassword: 'Masquer le mot de passe',
  strength: {
    1: 'Mot de passe trop faible',
    2: 'Mot de passe correct',
    3: 'Bon mot de passe',
    4: 'Excellent mot de passe',
  },
  registerSubmit: 'Créer mon compte',
  loginTitle: 'Bon retour.',
  loginLead: 'Connectez-vous pour suivre vos réservations.',
  loginPasswordPlaceholder: 'Votre mot de passe',
  loginSubmit: 'Se connecter',
  loginNoAccount: 'Pas encore de compte ?',
  loginCreateAccount: 'Créer un compte',
  logo: 'ProxiService',
  registerWelcome: 'Compte créé. Un code vous a été envoyé par e-mail.',
  profileTitle: 'Profil',
  logout: 'Se déconnecter',
  logoutTitle: 'Se déconnecter ?',
  logoutText: 'Vous devrez saisir à nouveau votre e-mail et votre mot de passe.',
  logoutCancel: 'Annuler',
  close: 'Fermer',
} as const;

// The countdown of a code sent by email (CodeTimer).
export const codeTimerStrings = {
  validFor: (clock: string) => `Code valable encore ${clock}`,
  expired: 'Ce code a expiré',
  newCode: 'Recevoir un nouveau code',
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
export const authRequestErrors = {
  invalidCredentials: 'E-mail ou mot de passe incorrect.',
  emailTaken: 'Un compte existe déjà avec cet e-mail',
  network: 'Impossible de joindre le serveur. Vérifiez votre connexion.',
  suspended: 'Votre compte est suspendu. Contactez le support.',
  generic: 'Une erreur est survenue. Réessayez dans un instant.',
  // A field the server refused (VALIDATION_ERROR) although the screen's own checks accepted it.
  field: {
    name: 'Nom invalide',
    email: 'Adresse e-mail invalide',
    phone: 'Numéro tunisien : 8 chiffres',
    password: 'Mot de passe invalide (8 caractères, une lettre et un chiffre)',
  },
} as const;

export const authErrors = {
  name: {
    required: 'Entrez votre nom complet',
    tooShort: 'Au moins 2 caractères',
    tooLong: '60 caractères au plus',
  } satisfies Record<NameError, string>,
  email: {
    required: 'Entrez votre adresse e-mail',
    tooLong: '254 caractères au plus',
    invalid: 'Adresse e-mail invalide',
  } satisfies Record<EmailError, string>,
  phone: {
    required: 'Entrez votre numéro de téléphone',
    invalid: 'Numéro tunisien : 8 chiffres',
  } satisfies Record<PhoneError, string>,
  password: {
    required: 'Choisissez un mot de passe',
    tooShort: 'Au moins 8 caractères',
    noLetter: 'Ajoutez au moins une lettre',
    noDigit: 'Ajoutez au moins un chiffre',
    tooLong: '72 octets au plus (une lettre accentuée compte pour 2)',
  } satisfies Record<PasswordError, string>,
} as const;
