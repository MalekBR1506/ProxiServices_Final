import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CODE_VALID_MINUTES, sendCode } from '../../lib/mail';

// nodemailer is replaced by a fake: no email is ever sent and no network is used.
const { createTransport, sendMail } = vi.hoisted(() => ({
  createTransport: vi.fn(),
  sendMail: vi.fn(),
}));
vi.mock('nodemailer', () => ({ default: { createTransport } }));

let log: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  sendMail.mockReset().mockResolvedValue({ messageId: 'fake' });
  createTransport.mockReset().mockReturnValue({ sendMail });
  log = vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.stubEnv('NODE_ENV', 'development');
  vi.stubEnv('SMTP_USER', '');
  vi.stubEnv('SMTP_PASS', '');
  vi.stubEnv('MAIL_FROM', '');
});

afterEach(() => {
  vi.unstubAllEnvs();
  log.mockRestore();
});

function withSmtp() {
  vi.stubEnv('SMTP_USER', 'proxiservice.app@gmail.com');
  vi.stubEnv('SMTP_PASS', 'abcd efgh ijkl mnop');
}

describe('sendCode without SMTP settings, outside production', () => {
  it.each(['development', 'test'])(
    'prints the code in the terminal in %s, and sends nothing',
    async (env) => {
      vi.stubEnv('NODE_ENV', env);

      await sendCode('client@proxiservice.tn', '123456', 'PASSWORD_RESET');

      expect(log).toHaveBeenCalledTimes(1);
      const line = log.mock.calls[0][0] as string;
      expect(line).toContain('PASSWORD_RESET');
      expect(line).toContain('client@proxiservice.tn');
      expect(line).toContain('123456');
      expect(createTransport).not.toHaveBeenCalled();
      expect(sendMail).not.toHaveBeenCalled();
    },
  );

  it('prints the purpose of the code, so a reset and a verification can be told apart', async () => {
    await sendCode('a@b.tn', '654321', 'EMAIL_VERIFY');

    expect(log.mock.calls[0][0]).toContain('EMAIL_VERIFY');
  });

  it('falls back to the terminal when only one of the two settings is set', async () => {
    vi.stubEnv('SMTP_USER', 'proxiservice.app@gmail.com');

    await sendCode('a@b.tn', '123456', 'PASSWORD_RESET');

    expect(sendMail).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledTimes(1);
  });

  it('treats settings that are only spaces as not set', async () => {
    vi.stubEnv('SMTP_USER', '   ');
    vi.stubEnv('SMTP_PASS', '   ');

    await sendCode('a@b.tn', '123456', 'PASSWORD_RESET');

    expect(sendMail).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledTimes(1);
  });
});

describe('sendCode without SMTP settings, in production', () => {
  it('refuses, and never prints the code in the logs of a real server', async () => {
    vi.stubEnv('NODE_ENV', 'production');

    await expect(sendCode('a@b.tn', '123456', 'PASSWORD_RESET')).rejects.toThrow(/SMTP_USER/);

    expect(log).not.toHaveBeenCalled();
    expect(sendMail).not.toHaveBeenCalled();
  });
});

describe('sendCode with SMTP settings', () => {
  it('sends the email through Gmail, and does not print the code', async () => {
    withSmtp();

    await sendCode('client@proxiservice.tn', '123456', 'PASSWORD_RESET');

    expect(sendMail).toHaveBeenCalledTimes(1);
    expect(log).not.toHaveBeenCalled();
    const options = createTransport.mock.calls[0][0];
    expect(options.service).toBe('gmail');
    expect(options.auth).toEqual({ user: 'proxiservice.app@gmail.com', pass: 'abcdefghijklmnop' });
  });

  it('removes the spaces of the app password (Google shows it in four groups)', async () => {
    withSmtp();

    await sendCode('a@b.tn', '123456', 'PASSWORD_RESET');

    expect(createTransport.mock.calls[0][0].auth.pass).toBe('abcdefghijklmnop');
  });

  it('sets time limits, so a dead SMTP server can not hang a request', async () => {
    withSmtp();

    await sendCode('a@b.tn', '123456', 'PASSWORD_RESET');

    const options = createTransport.mock.calls[0][0];
    for (const key of ['connectionTimeout', 'greetingTimeout', 'socketTimeout']) {
      expect(options[key]).toBeGreaterThan(0);
      expect(options[key]).toBeLessThanOrEqual(15_000);
    }
  });

  it('sends to the given address, from MAIL_FROM when it is set', async () => {
    withSmtp();
    vi.stubEnv('MAIL_FROM', 'ProxiService <noreply@proxiservice.tn>');

    await sendCode('client@proxiservice.tn', '123456', 'PASSWORD_RESET');

    expect(sendMail.mock.calls[0][0]).toMatchObject({
      from: 'ProxiService <noreply@proxiservice.tn>',
      to: 'client@proxiservice.tn',
    });
  });

  it('sends from the SMTP account when MAIL_FROM is empty', async () => {
    withSmtp();

    await sendCode('a@b.tn', '123456', 'PASSWORD_RESET');

    expect(sendMail.mock.calls[0][0].from).toBe('ProxiService <proxiservice.app@gmail.com>');
  });

  it('sends plain text only, with the code and the 15 minutes', async () => {
    withSmtp();

    await sendCode('a@b.tn', '123456', 'PASSWORD_RESET');

    const message = sendMail.mock.calls[0][0];
    expect(message.text).toContain('123456');
    expect(message.text).toContain(`${CODE_VALID_MINUTES} minutes`);
    expect(CODE_VALID_MINUTES).toBe(15);
    expect(message.subject).toContain('mot de passe');
    expect(message.html).toBeUndefined();
  });

  it('writes in French by default', async () => {
    withSmtp();

    await sendCode('a@b.tn', '123456', 'EMAIL_VERIFY');

    const message = sendMail.mock.calls[0][0];
    expect(message.text).toContain('Votre code de confirmation');
    expect(message.subject).toContain('adresse e-mail');
  });

  it.each([
    ['fr', 'PASSWORD_RESET', 'mot de passe'],
    ['fr', 'EMAIL_VERIFY', 'adresse e-mail'],
    ['en', 'PASSWORD_RESET', 'password'],
    ['en', 'EMAIL_VERIFY', 'email address'],
    ['ar', 'PASSWORD_RESET', 'كلمة المرور'],
    ['ar', 'EMAIL_VERIFY', 'بريدك الإلكتروني'],
  ] as const)('writes the %s message for %s', async (language, purpose, word) => {
    withSmtp();

    await sendCode('a@b.tn', '246810', purpose, language);

    const message = sendMail.mock.calls[0][0];
    expect(message.subject).toContain(word);
    expect(message.text).toContain('246810');
    expect(message.text).toContain(String(CODE_VALID_MINUTES));
  });

  it('never puts the SMTP password in the message or in the logs', async () => {
    withSmtp();
    vi.stubEnv('NODE_ENV', 'development');

    await sendCode('a@b.tn', '123456', 'PASSWORD_RESET');

    expect(JSON.stringify(sendMail.mock.calls)).not.toContain('abcdefghijklmnop');
    expect(JSON.stringify(log.mock.calls)).not.toContain('abcdefghijklmnop');
  });

  it('rejects when the email can not be sent: the caller decides what to answer', async () => {
    withSmtp();
    sendMail.mockRejectedValue(new Error('Invalid login: 535 Username and Password not accepted'));

    await expect(sendCode('a@b.tn', '123456', 'PASSWORD_RESET')).rejects.toThrow(/Invalid login/);
  });
});

describe('sendCode: what it refuses', () => {
  it.each(['12345', '1234567', 'abcdef', '12 456', '', '١٢٣٤٥٦'])(
    'refuses the code "%s": it must be exactly 6 digits',
    async (code) => {
      withSmtp();

      await expect(sendCode('a@b.tn', code, 'PASSWORD_RESET')).rejects.toThrow(/6 digits/);

      expect(sendMail).not.toHaveBeenCalled();
      expect(log).not.toHaveBeenCalled();
    },
  );

  it('refuses an address with a line break (it could add headers to the message)', async () => {
    withSmtp();

    await expect(
      sendCode('a@b.tn\r\nBcc: someone@else.tn', '123456', 'PASSWORD_RESET'),
    ).rejects.toThrow(/not valid/);

    expect(sendMail).not.toHaveBeenCalled();
  });
});
