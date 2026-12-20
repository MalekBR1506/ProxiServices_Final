import {
  checkResetCodeRequest,
  describeResetFailure,
  forgotPasswordRequest,
  previousStep,
  RESET_RESEND_SECONDS,
  resetPasswordRequest,
  secondsUntil,
} from '@/components/auth/password-reset';
import { api, ApiError } from '@/lib/api';

const failure = (code: string, fields?: Record<string, string>) =>
  new ApiError({ status: 400, code: code as ApiError['code'], message: 'x', fields });

const user = {
  id: 'user-1',
  name: 'Amine Gharbi',
  email: 'client@proxiservice.tn',
  phone: '+21622123456',
  role: 'CLIENT',
  createdAt: '2026-12-01T10:00:00.000Z',
};

afterEach(() => {
  jest.restoreAllMocks();
});

describe('the requests', () => {
  it('asks for a code with the trimmed email, in French', async () => {
    const post = jest.spyOn(api, 'post').mockResolvedValue({ ok: true });

    await forgotPasswordRequest('  client@proxiservice.tn ');

    expect(post).toHaveBeenCalledWith('/api/auth/forgot-password', {
      email: 'client@proxiservice.tn',
      language: 'fr',
    });
  });

  it('checks a code with the trimmed email', async () => {
    const post = jest.spyOn(api, 'post').mockResolvedValue({ valid: true });

    await checkResetCodeRequest(' client@proxiservice.tn ', '048213');

    expect(post).toHaveBeenCalledWith('/api/auth/check-reset-code', {
      email: 'client@proxiservice.tn',
      code: '048213',
    });
  });

  it('sends the email, the code and the password as typed, and gives the session', async () => {
    const post = jest.spyOn(api, 'post').mockResolvedValue({ token: 'jwt', user });

    const answer = await resetPasswordRequest(' client@proxiservice.tn', '048213', ' Nouveau1 ');

    expect(post).toHaveBeenCalledWith('/api/auth/reset-password', {
      email: 'client@proxiservice.tn',
      code: '048213',
      newPassword: ' Nouveau1 ',
    });
    expect(answer).toEqual({ token: 'jwt', user });
  });

  it('refuses an answer without a token', async () => {
    jest.spyOn(api, 'post').mockResolvedValue({ user });

    await expect(resetPasswordRequest('a@b.tn', '048213', 'Nouveau1')).rejects.toMatchObject({
      code: 'INVALID_RESPONSE',
    });
  });
});

describe('describeResetFailure', () => {
  it('sends the user back to the code when the code is refused', () => {
    expect(describeResetFailure(failure('INVALID_CODE'))).toMatchObject({
      step: 'code',
      field: true,
    });
  });

  it('shows a refused field under it, on its step', () => {
    expect(describeResetFailure(failure('VALIDATION_ERROR', { email: 'x' }))).toMatchObject({
      step: 'email',
      field: true,
    });
    expect(describeResetFailure(failure('VALIDATION_ERROR', { newPassword: 'x' }))).toMatchObject({
      step: 'password',
      field: true,
    });
  });

  it.each(['RATE_LIMITED', 'NETWORK_ERROR', 'INTERNAL_ERROR'])(
    'keeps the step and shows %s above the button',
    (code) => {
      const result = describeResetFailure(failure(code));
      expect(result.step).toBeUndefined();
      expect(result.field).toBe(false);
      expect(result.message).not.toBe('x');
    },
  );
});

describe('the steps and the resend delay', () => {
  it('goes back one step, then leaves the screen', () => {
    expect(previousStep('password')).toBe('code');
    expect(previousStep('code')).toBe('email');
    expect(previousStep('email')).toBeNull();
  });

  it('counts 60 seconds from the clock, never below zero', () => {
    expect(RESET_RESEND_SECONDS).toBe(60);
    expect(secondsUntil(61_000, 1_000)).toBe(60);
    expect(secondsUntil(61_000, 60_500)).toBe(1);
    expect(secondsUntil(61_000, 300_000)).toBe(0);
  });
});
