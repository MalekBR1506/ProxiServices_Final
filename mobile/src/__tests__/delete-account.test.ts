import { deleteMyAccount, describeDeleteFailure } from '@/components/account/delete-account';
import { deleteStrings } from '@/components/account/strings';
import { ApiError, configureApi } from '@/lib/api';
import { DEFAULT_ERROR_MESSAGE, ERROR_MESSAGES } from '@/lib/error-messages';

// The logic of the "Supprimer mon compte" screen (no render library in the project, so the screen is
// tested through what it calls): the request, the texts of the failures, and what happens on success.
// DELETE /api/account { password }: 200 { deleted: true }, 400 with fields.password for a wrong
// password, 403 for an ADMIN, 401 UNAUTHENTICATED (docs/api-contract.md, "Delete my account").

const API = 'http://192.168.1.20:3000';
const fetchMock = jest.fn();

function answer(status: number, body?: unknown) {
  fetchMock.mockResolvedValue({
    status,
    ok: status >= 200 && status < 300,
    text: async () => (body === undefined ? '' : JSON.stringify(body)),
  });
}

const contractError = (code: string, fields?: object) => ({
  error: { code, message: 'English message for developers', ...(fields ? { fields } : {}) },
});

const signOut = jest.fn(async () => undefined);
const showToast = jest.fn();
const actions = { signOut, showToast };

beforeEach(() => {
  fetchMock.mockReset();
  signOut.mockClear();
  showToast.mockClear();
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  process.env.EXPO_PUBLIC_API_URL = API;
  configureApi({ getToken: () => 'token-of-the-user', onUnauthorized: jest.fn() });
});

afterAll(() => {
  delete process.env.EXPO_PUBLIC_API_URL;
  configureApi(null);
});

describe('deleteMyAccount: the request', () => {
  it('sends DELETE /api/account with the password and the token', async () => {
    answer(200, { deleted: true });

    await deleteMyAccount('Demo1234', actions);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${API}/api/account`);
    expect(init.method).toBe('DELETE');
    expect(JSON.parse(init.body)).toEqual({ password: 'Demo1234' });
    expect(init.headers.Authorization).toBe('Bearer token-of-the-user');
  });
});

describe('deleteMyAccount: success', () => {
  it('shows the toast, then calls signOut, and answers ok', async () => {
    answer(200, { deleted: true });
    const order: string[] = [];
    showToast.mockImplementation(() => order.push('toast'));
    signOut.mockImplementation(async () => {
      order.push('signOut');
    });

    const result = await deleteMyAccount('Demo1234', actions);

    expect(result).toEqual({ ok: true });
    expect(showToast).toHaveBeenCalledWith('Votre compte a été supprimé.');
    expect(signOut).toHaveBeenCalledTimes(1);
    expect(order).toEqual(['toast', 'signOut']);
  });
});

describe('deleteMyAccount: failures change nothing and never sign out', () => {
  it('a wrong password shows the error under the password field', async () => {
    answer(400, contractError('VALIDATION_ERROR', { password: 'Wrong password' }));

    const result = await deleteMyAccount('Wrong1234', actions);

    expect(result).toEqual({ ok: false, failure: { passwordError: 'Mot de passe incorrect' } });
    expect(signOut).not.toHaveBeenCalled();
    expect(showToast).not.toHaveBeenCalled();
  });

  it('a 403 (an admin) says an admin account can not be deleted here', async () => {
    answer(403, contractError('FORBIDDEN'));

    const result = await deleteMyAccount('Demo1234', actions);

    expect(result).toEqual({ ok: false, failure: { general: deleteStrings.forbidden } });
    expect(signOut).not.toHaveBeenCalled();
  });

  it('no network says the server can not be reached', async () => {
    fetchMock.mockRejectedValue(new TypeError('Network request failed'));

    const result = await deleteMyAccount('Demo1234', actions);

    expect(result).toEqual({ ok: false, failure: { general: ERROR_MESSAGES.NETWORK_ERROR } });
    expect(signOut).not.toHaveBeenCalled();
  });

  it('a server error gives the generic text, not the English message', async () => {
    answer(500, contractError('INTERNAL_ERROR'));

    const result = await deleteMyAccount('Demo1234', actions);

    expect(result).toEqual({ ok: false, failure: { general: DEFAULT_ERROR_MESSAGE } });
    expect(signOut).not.toHaveBeenCalled();
  });
});

describe('describeDeleteFailure', () => {
  const apiError = (code: string, status: number, fields?: Record<string, string>) =>
    new ApiError({ status, code, message: 'English message for developers', fields });

  it('a VALIDATION_ERROR that does not name the password is a general text', () => {
    expect(
      describeDeleteFailure(apiError('VALIDATION_ERROR', 400, { body: 'Must be JSON' })),
    ).toEqual({
      general: DEFAULT_ERROR_MESSAGE,
    });
  });

  it('something that is not an ApiError is a general text', () => {
    expect(describeDeleteFailure(new Error('boom'))).toEqual({ general: DEFAULT_ERROR_MESSAGE });
  });
});

describe('the explanation of the screen', () => {
  it('lists what is erased and what is kept, and says it can not be undone', () => {
    const erased = deleteStrings.erased.join(' ');
    expect(erased).toMatch(/nom/);
    expect(erased).toMatch(/e-mail/);
    expect(erased).toMatch(/téléphone/);
    expect(erased).toMatch(/photo/);
    expect(erased).toMatch(/chatbot/);
    expect(erased).toMatch(/notifications/);
    expect(deleteStrings.kept.join(' ')).toMatch(/réservations et vos avis.*Utilisateur supprimé/);
    expect(deleteStrings.warning).toMatch(/définitive.*pas être annulée/);
  });
});
