import { api, API_TIMEOUT_MS, ApiError, configureApi } from '@/lib/api';

const API = 'http://192.168.1.20:3000';
const fetchMock = jest.fn();

// A fake answer of the server: the status and the text of the body (api.ts reads it with text()).
function answer(status: number, body?: unknown) {
  const text = body === undefined ? '' : typeof body === 'string' ? body : JSON.stringify(body);
  fetchMock.mockResolvedValue({
    status,
    ok: status >= 200 && status < 300,
    text: async () => text,
  });
}

function contractError(code: string, message = 'A message for developers.', fields?: object) {
  return { error: { code, message, ...(fields ? { fields } : {}) } };
}

let currentToken: string | null;
const onUnauthorized = jest.fn();

beforeEach(() => {
  fetchMock.mockReset();
  onUnauthorized.mockReset();
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  process.env.EXPO_PUBLIC_API_URL = API;
  currentToken = null;
  configureApi({ getToken: () => currentToken, onUnauthorized });
});

afterAll(() => {
  delete process.env.EXPO_PUBLIC_API_URL;
  configureApi(null);
});

// The error that a call throws, for the tests that look at its fields.
async function failure(call: Promise<unknown>): Promise<ApiError> {
  try {
    await call;
  } catch (error) {
    expect(error).toBeInstanceOf(ApiError);
    return error as ApiError;
  }
  throw new Error('The call should have failed');
}

describe('the request', () => {
  it('calls the API url with the path, and answers with the parsed JSON', async () => {
    answer(200, { ok: true });

    const result = await api.get<{ ok: boolean }>('/api/health');

    expect(result).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe(`${API}/api/health`);
    expect(fetchMock.mock.calls[0][1].method).toBe('GET');
  });

  it('accepts a path without a leading slash and an API url with trailing slashes', async () => {
    process.env.EXPO_PUBLIC_API_URL = `${API}//`;
    answer(200, {});

    await api.get('api/health');

    expect(fetchMock.mock.calls[0][0]).toBe(`${API}/api/health`);
  });

  it('keeps the query string of the path', async () => {
    answer(200, {});

    await api.get('/api/providers?category=plumbing&page=2');

    expect(fetchMock.mock.calls[0][0]).toBe(`${API}/api/providers?category=plumbing&page=2`);
  });

  it('answers undefined for an empty answer (204)', async () => {
    answer(204);

    expect(await api.delete('/api/notifications/1')).toBeUndefined();
  });

  it('is the same function as api.get with a method: api(path, { method })', async () => {
    answer(200, { ok: 1 });

    expect(await api('/api/health', { method: 'GET' })).toEqual({ ok: 1 });
    expect(fetchMock.mock.calls[0][1].method).toBe('GET');
  });

  it('lets a cancelled call throw its own error, and aborts the fetch', async () => {
    const controller = new AbortController();
    const abortError = Object.assign(new Error('Aborted'), { name: 'AbortError' });
    fetchMock.mockImplementation(async () => {
      controller.abort();
      throw abortError;
    });

    await expect(api.get('/api/health', { signal: controller.signal })).rejects.toBe(abortError);
    expect((fetchMock.mock.calls[0][1].signal as AbortSignal).aborted).toBe(true);
  });
});

describe('the helpers', () => {
  it.each([
    ['get', 'GET', false],
    ['delete', 'DELETE', false],
    ['post', 'POST', true],
    ['patch', 'PATCH', true],
    ['put', 'PUT', true],
  ] as const)('api.%s sends %s', async (helper, method, withBody) => {
    answer(200, {});

    if (withBody) {
      await api[helper]('/api/x', { a: 1 });
      expect(fetchMock.mock.calls[0][1].body).toBe(JSON.stringify({ a: 1 }));
    } else {
      await api[helper]('/api/x');
      expect(fetchMock.mock.calls[0][1].body).toBeUndefined();
    }
    expect(fetchMock.mock.calls[0][1].method).toBe(method);
  });

  it('sends the body as JSON with its content type, and no content type without a body', async () => {
    answer(200, {});

    await api.post('/api/auth/login', { email: 'a@b.tn', password: 'Demo1234' });
    await api.get('/api/health');

    const [withBody, withoutBody] = fetchMock.mock.calls.map((call) => call[1]);
    expect(withBody.headers['Content-Type']).toBe('application/json');
    expect(JSON.parse(withBody.body)).toEqual({ email: 'a@b.tn', password: 'Demo1234' });
    expect(withoutBody.headers['Content-Type']).toBeUndefined();
  });

  it('can send a falsy body such as 0 or false', async () => {
    answer(200, {});

    await api.post('/api/x', false);

    expect(fetchMock.mock.calls[0][1].body).toBe('false');
  });
});

describe('the Bearer token', () => {
  it('is sent when someone is logged in', async () => {
    currentToken = 'token-123';
    answer(200, {});

    await api.get('/api/auth/me');

    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe('Bearer token-123');
  });

  it('is not sent when nobody is logged in', async () => {
    answer(200, {});

    await api.get('/api/providers');

    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBeUndefined();
  });

  it('is read at each call: a login or a logout applies to the next call', async () => {
    answer(200, {});

    await api.get('/api/x');
    currentToken = 'token-A';
    await api.get('/api/x');
    currentToken = null;
    await api.get('/api/x');

    const sent = fetchMock.mock.calls.map((call) => call[1].headers.Authorization);
    expect(sent).toEqual([undefined, 'Bearer token-A', undefined]);
  });

  it('is not sent when the client is not connected to the login (no bridge)', async () => {
    configureApi(null);
    answer(200, {});

    await api.get('/api/x');

    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBeUndefined();
  });
});

describe('ApiError', () => {
  it('carries the status, the code and the message of the contract', async () => {
    answer(403, contractError('FORBIDDEN', "You don't have access to this."));

    const error = await failure(api.get('/api/bookings'));

    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe('ApiError');
    expect(error.status).toBe(403);
    expect(error.code).toBe('FORBIDDEN');
    expect(error.message).toBe("You don't have access to this.");
    expect(error.fields).toBeUndefined();
  });

  it('carries the fields of a VALIDATION_ERROR', async () => {
    answer(
      400,
      contractError('VALIDATION_ERROR', 'Some fields are invalid.', {
        email: 'Must be a valid email address',
        password: 'Required',
      }),
    );

    const error = await failure(api.post('/api/auth/register', {}));

    expect(error.status).toBe(400);
    expect(error.code).toBe('VALIDATION_ERROR');
    expect(error.fields).toEqual({
      email: 'Must be a valid email address',
      password: 'Required',
    });
  });

  it('ignores fields that are not text', async () => {
    answer(400, contractError('VALIDATION_ERROR', 'x', { email: 42 }));

    expect((await failure(api.get('/api/x'))).fields).toBeUndefined();
  });

  it.each([404, 409, 429, 500])('throws for the status %s', async (status) => {
    answer(status, contractError('SOME_CODE'));

    const error = await failure(api.get('/api/x'));

    expect(error.status).toBe(status);
    expect(error.code).toBe('SOME_CODE');
  });

  it.each([
    ['an HTML page', 500, '<html>Internal Server Error</html>'],
    ['an empty body', 502, undefined],
    ['JSON that is not an error', 500, { oops: true }],
    ['an error without a code', 500, { error: { message: 'x' } }],
    ['an error that is a text', 500, { error: 'boom' }],
  ])('is INVALID_RESPONSE, with the real status, for %s', async (_label, status, body) => {
    answer(status, body);

    const error = await failure(api.get('/api/x'));

    expect(error.code).toBe('INVALID_RESPONSE');
    expect(error.status).toBe(status);
    expect(error.message).toBe(`HTTP ${status}`);
  });

  it('is INVALID_RESPONSE when a 200 answer is not JSON', async () => {
    answer(200, '<html>hello</html>');

    const error = await failure(api.get('/api/x'));

    expect(error.code).toBe('INVALID_RESPONSE');
    expect(error.status).toBe(200);
  });

  it('is NETWORK_ERROR, with status 0, when the server can not be reached', async () => {
    fetchMock.mockRejectedValue(new TypeError('Network request failed'));

    const error = await failure(api.get('/api/health'));

    expect(error.code).toBe('NETWORK_ERROR');
    expect(error.status).toBe(0);
  });

  it('is NO_API_URL, without any request, when mobile/.env has no url', async () => {
    delete process.env.EXPO_PUBLIC_API_URL;

    const error = await failure(api.get('/api/health'));

    expect(error.code).toBe('NO_API_URL');
    expect(error.status).toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('a 401 and the login', () => {
  const unauthenticated = contractError('UNAUTHENTICATED', 'Not logged in.');

  it('signs the user out on 401 UNAUTHENTICATED for the current token, and still throws', async () => {
    currentToken = 'token-123';
    answer(401, unauthenticated);

    const error = await failure(api.get('/api/auth/me'));

    expect(error.status).toBe(401);
    expect(error.code).toBe('UNAUTHENTICATED');
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it('does NOT sign out a logged-in user on 401 INVALID_CREDENTIALS (wrong password at login)', async () => {
    currentToken = 'token-123';
    answer(401, contractError('INVALID_CREDENTIALS', 'Wrong email or password.'));

    const error = await failure(
      api.post('/api/auth/login', { email: 'client@proxiservice.tn', password: 'Wrong1234' }),
    );

    expect(error.status).toBe(401);
    expect(error.code).toBe('INVALID_CREDENTIALS');
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it('does not sign out when no token was sent (nobody was logged in)', async () => {
    answer(401, unauthenticated);

    await failure(api.get('/api/auth/me'));

    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it('does not sign out for a token that is no longer the current one (a late answer)', async () => {
    currentToken = 'old-token';
    fetchMock.mockImplementation(async () => {
      currentToken = 'new-token'; // the user logged in again while the request was running
      return { status: 401, ok: false, text: async () => JSON.stringify(unauthenticated) };
    });

    await failure(api.get('/api/auth/me'));

    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it.each([
    ['403 FORBIDDEN', 403, 'FORBIDDEN'],
    ['404 NOT_FOUND', 404, 'NOT_FOUND'],
    ['500', 500, 'INTERNAL'],
  ])('does not sign out on %s', async (_label, status, code) => {
    currentToken = 'token-123';
    answer(status, contractError(code));

    await failure(api.get('/api/x'));

    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it('does not sign out on a network error', async () => {
    currentToken = 'token-123';
    fetchMock.mockRejectedValue(new TypeError('Network request failed'));

    await failure(api.get('/api/x'));

    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it('does not sign out on a 401 that is not in the shape of the contract', async () => {
    currentToken = 'token-123';
    answer(401, '<html>Unauthorized</html>');

    const error = await failure(api.get('/api/x'));

    expect(error.code).toBe('INVALID_RESPONSE');
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it('still throws the ApiError when there is no bridge', async () => {
    configureApi(null);
    answer(401, unauthenticated);

    expect((await failure(api.get('/api/auth/me'))).code).toBe('UNAUTHENTICATED');
  });
});

// A fetch that never answers: it only ends when its signal is aborted (or already is).
function hangingFetch() {
  fetchMock.mockImplementation(
    (_url: string, init: { signal: AbortSignal }) =>
      new Promise((_resolve, reject) => {
        const fail = () => reject(Object.assign(new Error('Aborted'), { name: 'AbortError' }));
        // Like the real fetch: a signal that is already aborted fails at once.
        if (init.signal.aborted) fail();
        init.signal.addEventListener('abort', fail);
      }),
  );
}

describe('the 15 second timeout', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('waits 15 seconds', () => {
    expect(API_TIMEOUT_MS).toBe(15_000);
  });

  it('aborts a call that gets no answer and throws NETWORK_ERROR with a timeout message', async () => {
    hangingFetch();

    const pending = failure(api.get('/api/health'));
    await jest.advanceTimersByTimeAsync(API_TIMEOUT_MS);
    const error = await pending;

    expect(error.code).toBe('NETWORK_ERROR');
    expect(error.status).toBe(0);
    expect(error.message).toMatch(/timed out/i);
    expect((fetchMock.mock.calls[0][1].signal as AbortSignal).aborted).toBe(true);
  });

  it('does not abort before 15 seconds', async () => {
    hangingFetch();

    const pending = api.get('/api/health').catch((error: unknown) => error);
    await jest.advanceTimersByTimeAsync(API_TIMEOUT_MS - 1);

    expect((fetchMock.mock.calls[0][1].signal as AbortSignal).aborted).toBe(false);
    await jest.advanceTimersByTimeAsync(1);
    await pending;
  });

  it('keeps the caller signal working: cancelling gives the AbortError, not a timeout', async () => {
    hangingFetch();
    const controller = new AbortController();

    const pending = api.get('/api/health', { signal: controller.signal });
    const settled = pending.catch((error: unknown) => error);
    controller.abort();
    const error = await settled;

    expect(error).not.toBeInstanceOf(ApiError);
    expect((error as Error).name).toBe('AbortError');
  });

  it('throws the AbortError for a signal that was already aborted', async () => {
    hangingFetch();
    const controller = new AbortController();
    controller.abort();

    const error = await api
      .get('/api/health', { signal: controller.signal })
      .catch((e: unknown) => e);

    expect((error as Error).name).toBe('AbortError');
  });

  it('is not a timeout when the server answers in time, and leaves no timer running', async () => {
    answer(200, { ok: true });

    await expect(api.get('/api/health')).resolves.toEqual({ ok: true });
    expect(jest.getTimerCount()).toBe(0);
  });

  it('a slow body also times out (the answer started but never finishes)', async () => {
    fetchMock.mockImplementation((_url: string, init: { signal: AbortSignal }) =>
      Promise.resolve({
        status: 200,
        ok: true,
        text: () =>
          new Promise((_resolve, reject) => {
            init.signal.addEventListener('abort', () => reject(new Error('Aborted')));
          }),
      }),
    );

    const pending = failure(api.get('/api/health'));
    await jest.advanceTimersByTimeAsync(API_TIMEOUT_MS);

    expect((await pending).message).toMatch(/timed out/i);
  });

  it('waits for a longer timeoutMs and reports it in the message', async () => {
    hangingFetch();

    const pending = failure(api.post('/api/chat', { message: 'bonjour' }, { timeoutMs: 25_000 }));
    await jest.advanceTimersByTimeAsync(API_TIMEOUT_MS);
    expect((fetchMock.mock.calls[0][1].signal as AbortSignal).aborted).toBe(false);

    await jest.advanceTimersByTimeAsync(25_000 - API_TIMEOUT_MS);
    const error = await pending;

    expect((fetchMock.mock.calls[0][1].signal as AbortSignal).aborted).toBe(true);
    expect(error.code).toBe('NETWORK_ERROR');
    expect(error.message).toBe('The request timed out after 25 seconds');
  });

  it('accepts timeoutMs on every helper and keeps 15 seconds when it is not given', async () => {
    hangingFetch();

    const pending = failure(api.get('/api/health', { timeoutMs: 2_000 }));
    await jest.advanceTimersByTimeAsync(2_000);

    expect((await pending).message).toBe('The request timed out after 2 seconds');

    fetchMock.mockClear();
    hangingFetch();
    const other = failure(api.get('/api/health'));
    await jest.advanceTimersByTimeAsync(API_TIMEOUT_MS);
    expect((await other).message).toBe('The request timed out after 15 seconds');
  });

  it('does not sign out on a timeout', async () => {
    currentToken = 'token-a';
    hangingFetch();

    const pending = failure(api.get('/api/me'));
    await jest.advanceTimersByTimeAsync(API_TIMEOUT_MS);
    await pending;

    expect(onUnauthorized).not.toHaveBeenCalled();
  });
});
