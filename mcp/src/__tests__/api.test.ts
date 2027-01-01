import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createApiClient, type FetchLike } from '../api.js';
import { getApiUrl, isDevelopmentHost } from '../config.js';
import { BASE_URL, fakeApi } from './fake-api.js';

describe('the API client', () => {
  it('sends GET only, to the configured API', async () => {
    const { api, calls } = fakeApi({ '/api/categories': { status: 200, body: { items: [] } } });

    const result = await api.get('/api/categories', {
      query: { page: 2, empty: '', skip: undefined },
    });

    assert.deepEqual(result, { ok: true, status: 200, data: { items: [] } });
    assert.equal(calls.length, 1);
    assert.equal(calls[0]?.method, 'GET');
    assert.equal(calls[0]?.url.origin, BASE_URL);
    assert.equal(calls[0]?.url.search, '?page=2');
  });

  it('never follows a redirect', async () => {
    let redirect: RequestInit['redirect'];
    const fetchImpl: FetchLike = async (_input, init) => {
      redirect = init.redirect;
      return Response.json({});
    };

    await createApiClient(BASE_URL, fetchImpl).get('/api/categories');

    assert.equal(redirect, 'error');
  });

  it('refuses a path outside /api/', async () => {
    const { api, calls } = fakeApi({});

    await assert.rejects(api.get('/admin'), /Only \/api\/ paths/);
    assert.equal(calls.length, 0);
  });

  it('reads the error shape of the API', async () => {
    const { api } = fakeApi({
      '/api/providers': {
        status: 400,
        body: { error: { code: 'VALIDATION_ERROR', message: 'Invalid query.' } },
      },
    });

    assert.deepEqual(await api.get('/api/providers'), {
      ok: false,
      status: 400,
      code: 'VALIDATION_ERROR',
      message: 'Invalid query.',
    });
  });

  it('answers a short message when the API can not be reached', async () => {
    const { api } = fakeApi({ '/api/providers': 'network-error' });

    const result = await api.get('/api/providers');

    assert.equal(result.ok, false);
    assert.match(result.ok ? '' : result.message, /Could not reach the ProxiService API/);
  });
});

describe('getApiUrl', () => {
  it('defaults to the local server', () => {
    assert.equal(getApiUrl({}), 'http://localhost:3000');
  });

  it('drops the trailing slash', () => {
    assert.equal(
      getApiUrl({ PROXISERVICE_API_URL: 'http://192.168.1.10:3000/' }),
      'http://192.168.1.10:3000',
    );
  });

  it('refuses a value that is not an http(s) URL', () => {
    assert.throws(() => getApiUrl({ PROXISERVICE_API_URL: 'file:///etc/passwd' }), /http/);
    assert.throws(() => getApiUrl({ PROXISERVICE_API_URL: 'not a url' }), /not a valid URL/);
  });
});

describe('the API host (never production)', () => {
  it('accepts this computer and the private networks', () => {
    for (const url of [
      'http://localhost:3000',
      'http://127.0.0.1:3000',
      'http://[::1]:3000',
      'http://192.168.1.10:3000',
      'http://10.0.0.5:3000',
      'http://172.16.0.2:3000',
      'http://172.31.255.1:3000',
    ]) {
      assert.doesNotThrow(() => getApiUrl({ PROXISERVICE_API_URL: url }), url);
    }
  });

  it('refuses any other host, where the token could leave the laptop', () => {
    for (const url of [
      'https://depanini-api.vercel.app',
      'https://example.com',
      'http://8.8.8.8',
      'http://172.32.0.1:3000',
      'http://192.169.1.1:3000',
      'http://10.0.0.5.evil.com',
      'http://localhost.evil.com',
    ]) {
      assert.throws(() => getApiUrl({ PROXISERVICE_API_URL: url }), /local or private/, url);
    }
  });

  it('accepts another host only with PROXISERVICE_ALLOW_ANY_HOST=1', () => {
    const env = { PROXISERVICE_API_URL: 'https://staging.example.com/' };
    assert.throws(() => getApiUrl(env), /local or private/);
    assert.throws(() => getApiUrl({ ...env, PROXISERVICE_ALLOW_ANY_HOST: 'true' }), /local/);
    assert.equal(
      getApiUrl({ ...env, PROXISERVICE_ALLOW_ANY_HOST: '1' }),
      'https://staging.example.com',
    );
  });

  it('reads a hostname in any case', () => {
    assert.equal(isDevelopmentHost('LOCALHOST'), true);
    assert.equal(isDevelopmentHost('999.1.1.1'), false);
  });
});
