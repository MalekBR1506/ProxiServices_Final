import { loginRequest, registerRequest, describeFailure } from '@/components/auth/requests';
import { authRequestErrors } from '@/components/auth/strings';
import { api, ApiError } from '@/lib/api';

const USER = {
  id: 'u1',
  name: 'Imen',
  email: 'imen@example.tn',
  phone: '+21622123456',
  role: 'CLIENT',
  createdAt: '2026-01-01T00:00:00.000Z',
};

afterEach(() => jest.restoreAllMocks());

function apiError(code: string, status: number, fields?: Record<string, string>) {
  return new ApiError({ status, code, message: 'English message for developers', fields });
}

describe('describeFailure', () => {
  it('gives one general message for a wrong email or password, with a red border on both fields', () => {
    expect(describeFailure(apiError('INVALID_CREDENTIALS', 401), 'login')).toEqual({
      general: 'E-mail ou mot de passe incorrect.',
      fields: {},
      invalid: ['email', 'password'],
    });
  });

  it('explains a suspended account', () => {
    expect(describeFailure(apiError('ACCOUNT_SUSPENDED', 403), 'login')).toEqual({
      general: 'Votre compte est suspendu. Contactez le support.',
      fields: {},
      invalid: [],
    });
  });

  it('puts EMAIL_TAKEN under the email field', () => {
    expect(describeFailure(apiError('EMAIL_TAKEN', 409), 'register')).toEqual({
      fields: { email: authRequestErrors.emailTaken },
      invalid: [],
    });
  });

  it('register: puts VALIDATION_ERROR fields under their inputs, in French', () => {
    const failure = describeFailure(
      apiError('VALIDATION_ERROR', 400, { phone: 'Must be a Tunisian phone number', extra: 'x' }),
      'register',
    );
    expect(failure).toEqual({ fields: { phone: authRequestErrors.field.phone }, invalid: [] });
  });

  it('register: falls back to a general message when no known field is named', () => {
    const failure = describeFailure(apiError('VALIDATION_ERROR', 400, { other: 'x' }), 'register');
    expect(failure.general).toBe(authRequestErrors.generic);
    expect(failure.fields).toEqual({});
  });

  it('login: a VALIDATION_ERROR is a generic text, not the register rules', () => {
    const failure = describeFailure(
      apiError('VALIDATION_ERROR', 400, { email: 'Must be a valid email address', name: 'x' }),
      'login',
    );
    expect(failure).toEqual({
      general: authRequestErrors.generic,
      fields: {},
      invalid: ['email'],
    });
  });

  it('explains a network failure', () => {
    for (const code of ['NETWORK_ERROR', 'NO_API_URL']) {
      expect(describeFailure(apiError(code, 0), 'login').general).toBe(authRequestErrors.network);
    }
    expect(describeFailure(apiError('NETWORK_ERROR', 0), 'register').general).toBe(
      'Impossible de joindre le serveur. Vérifiez votre connexion.',
    );
  });

  it('never shows the English message of the API', () => {
    const texts = [
      apiError('SERVER_ERROR', 500),
      apiError('INVALID_RESPONSE', 502),
      new Error('boom'),
    ].map((error) => describeFailure(error, 'login').general);
    expect(texts).toEqual([
      authRequestErrors.generic,
      authRequestErrors.generic,
      authRequestErrors.generic,
    ]);
  });
});

describe('loginRequest and registerRequest', () => {
  it('posts the trimmed email and the password as typed', async () => {
    const post = jest.spyOn(api, 'post').mockResolvedValue({ token: 't', user: USER });
    const answer = await loginRequest('  imen@example.tn ', ' Demo1234 ');
    expect(post).toHaveBeenCalledWith('/api/auth/login', {
      email: 'imen@example.tn',
      password: ' Demo1234 ',
    });
    expect(answer).toEqual({ token: 't', user: USER });
  });

  it('posts the register form with the role', async () => {
    const post = jest.spyOn(api, 'post').mockResolvedValue({ token: 't', user: USER });
    await registerRequest(
      { name: ' Imen ', email: 'imen@example.tn ', phone: '22 123 456', password: 'Demo1234' },
      'PROVIDER',
    );
    expect(post).toHaveBeenCalledWith('/api/auth/register', {
      name: 'Imen',
      email: 'imen@example.tn',
      phone: '22 123 456',
      password: 'Demo1234',
      role: 'PROVIDER',
      // The language of the verification email.
      language: 'fr',
    });
  });

  it('refuses an answer without a token or with a broken user', async () => {
    jest.spyOn(api, 'post').mockResolvedValue({ token: 't', user: { id: 1 } });
    await expect(loginRequest('a@b.tn', 'x')).rejects.toMatchObject({ code: 'INVALID_RESPONSE' });
  });
});
