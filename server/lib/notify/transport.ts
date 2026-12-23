import nodemailer from 'nodemailer';

// Sends one plain-text email with the SMTP settings of lib/mail.ts (SMTP_USER, SMTP_PASS, MAIL_FROM).
// lib/mail.ts only exports `sendCode`, which is for the 6-digit codes, so the few lines that open the
// connection are repeated here; when mail.ts exports a general `sendMail`, this file can go.
//
// Without the settings, outside production, nothing is sent and a line says so (never the address or
// the text). In production the settings are required: the function rejects, and the caller logs it.

const TIMEOUT_MS = 10_000;

export type OutgoingMail = { to: string; subject: string; text: string };

function smtpSettings(): { user: string; pass: string; from: string } | null {
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.replaceAll(/\s+/g, '');
  if (!user || !pass) return null;
  return { user, pass, from: process.env.MAIL_FROM?.trim() || `ProxiService <${user}>` };
}

export async function sendMail({ to, subject, text }: OutgoingMail): Promise<void> {
  // A line break in an address or a subject could add headers to the message.
  if (/[\r\n]/.test(to) || /[\r\n]/.test(subject)) throw new Error('The email is not valid');

  const smtp = smtpSettings();
  if (!smtp) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('SMTP_USER and SMTP_PASS are not set: the email can not be sent');
    }
    console.log('[mail] SMTP is not set, so nothing was sent.');
    return;
  }

  const transport = nodemailer.createTransport({
    service: 'gmail',
    auth: { user: smtp.user, pass: smtp.pass },
    connectionTimeout: TIMEOUT_MS,
    greetingTimeout: TIMEOUT_MS,
    socketTimeout: TIMEOUT_MS,
  });
  await transport.sendMail({ from: smtp.from, to, subject, text });
}
