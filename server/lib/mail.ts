import nodemailer from 'nodemailer';

import type { VerificationPurpose } from '../app/generated/prisma/client';

// Sending the 6-digit codes of the forgot password and email verification flows by email.
//
// With SMTP_USER and SMTP_PASS set (a Gmail account and its app password, see the README), the code
// is sent by email. Without them, outside production, the code is printed in the terminal of the
// server instead, so everybody can test the flows without an email account. In production the
// settings are required: a code is never printed in the logs of a real server.

export type MailLanguage = 'fr' | 'ar' | 'en';

// How long a code stays valid. The code routes use the same number to set `expiresAt`.
export const CODE_VALID_MINUTES = 15;

const CODE_PATTERN = /^\d{6}$/;
const TIMEOUT_MS = 10_000;

type Message = { subject: string; text: string };

// Short plain text, no HTML. The code is the only thing that changes.
const messages: Record<MailLanguage, Record<VerificationPurpose, (code: string) => Message>> = {
  fr: {
    PASSWORD_RESET: (code) => ({
      subject: 'ProxiService : votre code pour changer le mot de passe',
      text: `Votre code ProxiService est ${code}.\nIl est valable ${CODE_VALID_MINUTES} minutes.\nSi vous n'avez rien demandé, ignorez ce message : votre mot de passe ne change pas.`,
    }),
    EMAIL_VERIFY: (code) => ({
      subject: 'ProxiService : confirmez votre adresse e-mail',
      text: `Votre code de confirmation ProxiService est ${code}.\nIl est valable ${CODE_VALID_MINUTES} minutes.\nSi vous n'avez pas créé de compte, ignorez ce message.`,
    }),
  },
  en: {
    PASSWORD_RESET: (code) => ({
      subject: 'ProxiService: your code to change your password',
      text: `Your ProxiService code is ${code}.\nIt is valid for ${CODE_VALID_MINUTES} minutes.\nIf you did not ask for it, ignore this message: your password does not change.`,
    }),
    EMAIL_VERIFY: (code) => ({
      subject: 'ProxiService: confirm your email address',
      text: `Your ProxiService confirmation code is ${code}.\nIt is valid for ${CODE_VALID_MINUTES} minutes.\nIf you did not create an account, ignore this message.`,
    }),
  },
  ar: {
    PASSWORD_RESET: (code) => ({
      subject: 'ProxiService: رمز تغيير كلمة المرور',
      text: `رمز ProxiService الخاص بك هو ${code}.\nصالح لمدة ${CODE_VALID_MINUTES} دقيقة.\nإذا لم تطلب ذلك، تجاهل هذه الرسالة: كلمة المرور لن تتغير.`,
    }),
    EMAIL_VERIFY: (code) => ({
      subject: 'ProxiService: تأكيد بريدك الإلكتروني',
      text: `رمز التأكيد الخاص بك في ProxiService هو ${code}.\nصالح لمدة ${CODE_VALID_MINUTES} دقيقة.\nإذا لم تنشئ حسابًا، تجاهل هذه الرسالة.`,
    }),
  },
};

// The SMTP settings, or null when they are not both set.
function smtpSettings(): { user: string; pass: string; from: string } | null {
  const user = process.env.SMTP_USER?.trim();
  // Google shows an app password in four groups ("abcd efgh ijkl mnop"): the spaces are not part of it.
  const pass = process.env.SMTP_PASS?.replaceAll(/\s+/g, '');
  if (!user || !pass) return null;
  return { user, pass, from: process.env.MAIL_FROM?.trim() || `ProxiService <${user}>` };
}

// Sends `code` to `email`. Rejects when the code is not 6 digits, when the settings are missing in
// production, or when the email can not be sent: the caller decides what to answer.
export async function sendCode(
  email: string,
  code: string,
  purpose: VerificationPurpose,
  language: MailLanguage = 'fr',
): Promise<void> {
  if (!CODE_PATTERN.test(code)) throw new Error('The code must be exactly 6 digits');
  // A line break in an address could add headers to the message.
  if (/[\r\n]/.test(email)) throw new Error('The email address is not valid');

  const smtp = smtpSettings();
  if (!smtp) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('SMTP_USER and SMTP_PASS are not set: the code can not be sent');
    }
    console.log(
      `[mail] ${purpose} code for ${email}: ${code} (valid ${CODE_VALID_MINUTES} minutes). SMTP is not set, so nothing was sent.`,
    );
    return;
  }

  const { subject, text } = messages[language][purpose](code);
  const transport = nodemailer.createTransport({
    service: 'gmail',
    auth: { user: smtp.user, pass: smtp.pass },
    connectionTimeout: TIMEOUT_MS,
    greetingTimeout: TIMEOUT_MS,
    socketTimeout: TIMEOUT_MS,
  });
  await transport.sendMail({ from: smtp.from, to: email, subject, text });
}

// The alert sent after a password change: the date, and what to do when it was not the owner.
const changedMessages: Record<MailLanguage, (when: string) => Message> = {
  fr: (when) => ({
    subject: 'ProxiService : votre mot de passe a été modifié',
    text: `Votre mot de passe ProxiService a été modifié le ${when}.\nVos autres appareils ont été déconnectés.\nSi ce n'est pas vous, réinitialisez votre mot de passe tout de suite avec « Mot de passe oublié ».`,
  }),
  en: (when) => ({
    subject: 'ProxiService: your password was changed',
    text: `Your ProxiService password was changed on ${when}.\nYour other devices were signed out.\nIf this was not you, reset your password now with "Forgot password".`,
  }),
  ar: (when) => ({
    subject: 'ProxiService: تم تغيير كلمة المرور',
    text: `تم تغيير كلمة مرور ProxiService الخاصة بك في ${when}.\nتم تسجيل الخروج من أجهزتك الأخرى.\nإذا لم تكن أنت، أعد تعيين كلمة المرور فورًا عبر «نسيت كلمة المرور».`,
  }),
};

const LOCALES: Record<MailLanguage, string> = { fr: 'fr-FR', en: 'en-GB', ar: 'ar-TN-u-nu-latn' };

// The date of the alert, in the language of the user and in the time of Tunisia.
export function formatChangeDate(when: Date, language: MailLanguage): string {
  return new Intl.DateTimeFormat(LOCALES[language], {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone: 'Africa/Tunis',
    hourCycle: 'h23',
  }).format(when);
}

// Tells the owner of the account that the password changed. Like sendCode: without SMTP settings the
// message is printed outside production (no password, no code in it), and rejects in production.
export async function sendPasswordChanged(
  email: string,
  language: MailLanguage = 'fr',
  when: Date = new Date(),
): Promise<void> {
  if (/[\r\n]/.test(email)) throw new Error('The email address is not valid');

  const { subject, text } = changedMessages[language](formatChangeDate(when, language));
  const smtp = smtpSettings();
  if (!smtp) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('SMTP_USER and SMTP_PASS are not set: the alert can not be sent');
    }
    console.log(
      `[mail] password changed alert for ${email}. SMTP is not set, so nothing was sent.`,
    );
    return;
  }

  const transport = nodemailer.createTransport({
    service: 'gmail',
    auth: { user: smtp.user, pass: smtp.pass },
    connectionTimeout: TIMEOUT_MS,
    greetingTimeout: TIMEOUT_MS,
    socketTimeout: TIMEOUT_MS,
  });
  await transport.sendMail({ from: smtp.from, to: email, subject, text });
}
