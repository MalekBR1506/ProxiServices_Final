import { authRequestErrors, verifyStrings } from '@/components/auth/strings';
import {
  CODE_LENGTH,
  describeVerifyFailure,
  isCodeComplete,
  RESEND_COOLDOWN_SECONDS,
  resendCodeRequest,
  sanitizeCode,
  verifyEmailRequest,
} from '@/components/auth/verify-email';
import { api, ApiError } from '@/lib/api';

// The logic behind the banner "Vérifiez votre e-mail": what is typed, the two requests, and the text
// shown for each failure. (The screen itself is tested on a phone.)

const USER = {
  id: 'user-1',
  name: 'Amine Gharbi',
  email: 'client@proxiservice.tn',
  phone: '+21622123456',
  role: 'CLIENT',
  createdAt: '2026-12-01T10:00:00.000Z',
  emailVerified: true,
};

const failure = (code: string, status = 400) =>
  new ApiError({ status, code, message: 'English message for developers' });

afterEach(() => jest.restoreAllMocks());

describe('sanitizeCode', () => {
  it('keeps the digits, at most 6', () => {
    expect(sanitizeCode('482913')).toBe('482913');
    expect(sanitizeCode('4829137')).toBe('482913');
    expect(sanitizeCode('48')).toBe('48');
    expect(sanitizeCode('')).toBe('');
  });

  it('removes spaces, dashes and letters: a code pasted as "482 913" or "Code: 482-913" works', () => {
    expect(sanitizeCode('482 913')).toBe('482913');
    expect(sanitizeCode('Code : 482-913')).toBe('482913');
    expect(sanitizeCode('abc')).toBe('');
  });

  it('turns Arabic-Indic digits into 0-9 (an Arabic keyboard types them)', () => {
    expect(sanitizeCode('٤٨٢٩١٣')).toBe('482913');
    expect(sanitizeCode('۴۸۲۹۱۳')).toBe('482913');
    expect(sanitizeCode('٤٨2٩1۳')).toBe('482913');
  });

  it('keeps the leading zeros of a code', () => {
    expect(sanitizeCode('048213')).toBe('048213');
  });
});

describe('isCodeComplete', () => {
  it('is true for exactly 6 digits', () => {
    expect(CODE_LENGTH).toBe(6);
    expect(isCodeComplete('482913')).toBe(true);
    expect(isCodeComplete('48291')).toBe(false);
    expect(isCodeComplete('')).toBe(false);
  });
});

describe('verifyEmailRequest', () => {
  it('posts the code and returns the user of the server (emailVerified true)', async () => {
    const post = jest.spyOn(api, 'post').mockResolvedValue({ user: USER });

    const user = await verifyEmailRequest('482913');

    expect(post).toHaveBeenCalledWith('/api/auth/verify-email', { code: '482913' });
    expect(user).toEqual(USER);
  });

  it('refuses an answer without a user, or with a broken one', async () => {
    jest.spyOn(api, 'post').mockResolvedValue({});
    await expect(verifyEmailRequest('482913')).rejects.toMatchObject({ code: 'INVALID_RESPONSE' });

    jest.spyOn(api, 'post').mockResolvedValue({ user: { id: 1 } });
    await expect(verifyEmailRequest('482913')).rejects.toMatchObject({ code: 'INVALID_RESPONSE' });
  });

  it('lets the error of the server through, for describeVerifyFailure', async () => {
    jest.spyOn(api, 'post').mockRejectedValue(failure('INVALID_CODE'));

    await expect(verifyEmailRequest('482913')).rejects.toMatchObject({ code: 'INVALID_CODE' });
  });
});

describe('resendCodeRequest', () => {
  it('posts to resend-code, in French', async () => {
    const post = jest.spyOn(api, 'post').mockResolvedValue({ ok: true });

    await resendCodeRequest();

    expect(post).toHaveBeenCalledWith('/api/auth/resend-code', { language: 'fr' });
  });

  it('waits 30 seconds before it can be used again', () => {
    expect(RESEND_COOLDOWN_SECONDS).toBe(30);
  });
});

describe('describeVerifyFailure', () => {
  it('says that the code is wrong or expired for INVALID_CODE (the server gives one answer for both)', () => {
    expect(describeVerifyFailure(failure('INVALID_CODE'))).toBe(verifyStrings.invalidCode);
  });

  it('says to wait for RATE_LIMITED', () => {
    expect(describeVerifyFailure(failure('RATE_LIMITED', 429))).toBe(verifyStrings.tooMany);
  });

  it('asks for the 6 digits when the server refused the format', () => {
    expect(describeVerifyFailure(failure('VALIDATION_ERROR'))).toBe(verifyStrings.incomplete);
  });

  it('says that the server can not be reached when there is no network or no API address', () => {
    expect(describeVerifyFailure(failure('NETWORK_ERROR', 0))).toBe(authRequestErrors.network);
    expect(describeVerifyFailure(failure('NO_API_URL', 0))).toBe(authRequestErrors.network);
  });

  it('gives a general text for anything else, and never shows the English message of the API', () => {
    for (const error of [failure('INTERNAL_ERROR', 500), new Error('boom'), 'text', null]) {
      const message = describeVerifyFailure(error);
      expect(message).toBe(authRequestErrors.generic);
      expect(message).not.toContain('English');
    }
  });

  it('has a French text for each case, with the 15 minutes of the code', () => {
    expect(verifyStrings.text('a@b.tn')).toContain('a@b.tn');
    expect(verifyStrings.text('a@b.tn')).toContain('6 chiffres');
    expect(verifyStrings.text('a@b.tn')).toContain('15 minutes');
    expect(verifyStrings.resendIn(12)).toContain('12');
  });
});
