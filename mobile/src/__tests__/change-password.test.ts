import { changePasswordRequest, describeChangeFailure } from '@/components/auth/change-password';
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

describe('changePasswordRequest', () => {
  it('sends both passwords as typed and gives the new session', async () => {
    const post = jest.spyOn(api, 'post').mockResolvedValue({ token: 'jwt', user });

    const answer = await changePasswordRequest(' Old12345 ', 'New12345');

    expect(post).toHaveBeenCalledWith('/api/auth/change-password', {
      currentPassword: ' Old12345 ',
      newPassword: 'New12345',
    });
    expect(answer).toEqual({ token: 'jwt', user });
  });

  it('refuses an answer without a token', async () => {
    jest.spyOn(api, 'post').mockResolvedValue({ user });

    await expect(changePasswordRequest('a', 'New12345')).rejects.toMatchObject({
      code: 'INVALID_RESPONSE',
    });
  });
});

describe('describeChangeFailure', () => {
  it('shows a wrong current password under its field', () => {
    const result = describeChangeFailure(failure('VALIDATION_ERROR', { currentPassword: 'x' }));

    expect(result.currentPassword).toMatch(/incorrect/);
    expect(result.general).toBeUndefined();
  });

  it('shows a refused new password under its field', () => {
    expect(
      describeChangeFailure(failure('VALIDATION_ERROR', { newPassword: 'x' })).newPassword,
    ).toBeDefined();
  });

  it.each(['RATE_LIMITED', 'NETWORK_ERROR', 'INTERNAL_ERROR'])(
    'shows %s above the button',
    (code) => {
      expect(describeChangeFailure(failure(code)).general).toBeDefined();
    },
  );
});
