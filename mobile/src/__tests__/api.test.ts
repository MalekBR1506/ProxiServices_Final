import { ApiError, apiGet, buildUrl } from '@/lib/api';

describe('buildUrl', () => {
  it('joins the base URL and the path with one slash', () => {
    expect(buildUrl('http://192.168.1.20:3000', '/api/categories')).toBe(
      'http://192.168.1.20:3000/api/categories',
    );
    expect(buildUrl('http://192.168.1.20:3000/', 'api/categories')).toBe(
      'http://192.168.1.20:3000/api/categories',
    );
  });

  it('fails clearly when EXPO_PUBLIC_API_URL is not set', () => {
    expect(() => buildUrl(undefined, '/api/categories')).toThrow(ApiError);
    expect(() => buildUrl('', '/api/categories')).toThrow(/EXPO_PUBLIC_API_URL/);
  });
});

describe('apiGet', () => {
  const original = process.env.EXPO_PUBLIC_API_URL;

  beforeEach(() => {
    process.env.EXPO_PUBLIC_API_URL = 'http://api.test';
  });

  afterEach(() => {
    process.env.EXPO_PUBLIC_API_URL = original;
    jest.restoreAllMocks();
  });

  it('returns the JSON body of a 200', async () => {
    const fetchMock = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(Response.json({ items: [1] }, { status: 200 }));

    await expect(apiGet('/api/categories')).resolves.toEqual({ items: [1] });
    expect(fetchMock.mock.calls[0][0]).toBe('http://api.test/api/categories');
  });

  it('turns an API error into an ApiError with its code and status', async () => {
    jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(
        Response.json({ error: { code: 'NOT_FOUND', message: 'No such thing.' } }, { status: 404 }),
      );

    await expect(apiGet('/api/x')).rejects.toMatchObject({
      name: 'ApiError',
      status: 404,
      code: 'NOT_FOUND',
      message: 'No such thing.',
    });
  });

  it('gives an ApiError for an error that is not JSON', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('boom', { status: 502 }));

    await expect(apiGet('/api/x')).rejects.toMatchObject({ status: 502, code: 'HTTP_ERROR' });
  });

  it('gives NETWORK_ERROR when the server can not be reached', async () => {
    jest.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Network request failed'));

    await expect(apiGet('/api/x')).rejects.toMatchObject({ status: null, code: 'NETWORK_ERROR' });
  });
});
