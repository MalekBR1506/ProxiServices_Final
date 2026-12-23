import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { formatChangeDate, sendPasswordChanged } from '../../lib/mail';

// nodemailer is replaced by a fake: no email is ever sent and no network is used.
const { createTransport, sendMail } = vi.hoisted(() => ({
  createTransport: vi.fn(),
  sendMail: vi.fn(),
}));
vi.mock('nodemailer', () => ({ default: { createTransport } }));

const WHEN = new Date('2026-12-23T21:30:00.000Z');

beforeEach(() => {
  sendMail.mockReset().mockResolvedValue({ messageId: 'fake' });
  createTransport.mockReset().mockReturnValue({ sendMail });
  vi.stubEnv('NODE_ENV', 'development');
  vi.stubEnv('SMTP_USER', 'proxiservice.app@gmail.com');
  vi.stubEnv('SMTP_PASS', 'abcd efgh ijkl mnop');
  vi.stubEnv('MAIL_FROM', '');
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('sendPasswordChanged', () => {
  it.each([
    ['fr', 'Votre mot de passe ProxiService a été modifié', 'Mot de passe oublié'],
    ['en', 'Your ProxiService password was changed', 'Forgot password'],
    ['ar', 'تم تغيير كلمة مرور ProxiService', 'نسيت كلمة المرور'],
  ] as const)(
    'writes the %s message with the date and the advice',
    async (language, start, advice) => {
      await sendPasswordChanged('client@proxiservice.tn', language, WHEN);

      expect(sendMail).toHaveBeenCalledTimes(1);
      const mail = sendMail.mock.calls[0][0] as { to: string; text: string; subject: string };
      expect(mail.to).toBe('client@proxiservice.tn');
      expect(mail.text).toContain(start);
      expect(mail.text).toContain(advice);
      // 21:30 UTC is 22:30 in Tunisia (UTC+1), on the same day.
      expect(mail.text).toMatch(/22[:.]30/);
      expect(mail.text).toContain('23');
      expect(mail.subject.length).toBeGreaterThan(10);
    },
  );

  it('never puts a password or a code in the message', async () => {
    await sendPasswordChanged('client@proxiservice.tn', 'fr', WHEN);
    const mail = sendMail.mock.calls[0][0] as { text: string };
    expect(mail.text).not.toMatch(/\d{6}/);
  });

  it('refuses an address with a line break', async () => {
    await expect(sendPasswordChanged('a@b.tn\nBcc: x@y.tn', 'fr', WHEN)).rejects.toThrow();
    expect(sendMail).not.toHaveBeenCalled();
  });

  it('only prints a line without SMTP settings, outside production', async () => {
    vi.stubEnv('SMTP_USER', '');
    vi.stubEnv('SMTP_PASS', '');
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    await sendPasswordChanged('client@proxiservice.tn', 'fr', WHEN);
    expect(sendMail).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledTimes(1);
  });

  it('rejects in production without SMTP settings', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('SMTP_USER', '');
    vi.stubEnv('SMTP_PASS', '');
    await expect(sendPasswordChanged('client@proxiservice.tn', 'fr', WHEN)).rejects.toThrow();
  });
});

describe('formatChangeDate', () => {
  it('uses the time of Tunisia', () => {
    expect(formatChangeDate(WHEN, 'en')).toMatch(/22[:.]30/);
  });
});
