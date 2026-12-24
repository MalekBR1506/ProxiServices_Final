import { configureApi } from '@/lib/api';
import { adminPhotoPath, removeProviderPhoto } from '@/lib/admin-photo';

const API = 'http://192.168.1.20:3000';
const fetchMock = jest.fn();

beforeEach(() => {
  fetchMock.mockReset().mockResolvedValue({
    status: 200,
    ok: true,
    text: async () => '{"avatarUrl":null}',
  });
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  process.env.EXPO_PUBLIC_API_URL = API;
  configureApi({ getToken: () => 'admin-token', onUnauthorized: jest.fn() });
});

afterAll(() => {
  delete process.env.EXPO_PUBLIC_API_URL;
  configureApi(null);
});

describe('removeProviderPhoto', () => {
  it('sends DELETE /api/admin/providers/{id}/avatar with the admin token', async () => {
    await removeProviderPhoto('profile-1');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${API}/api/admin/providers/profile-1/avatar`);
    expect(init.method).toBe('DELETE');
    expect(init.headers.Authorization).toBe('Bearer admin-token');
  });

  it('escapes the id in the path', () => {
    expect(adminPhotoPath('a/b c')).toBe('/api/admin/providers/a%2Fb%20c/avatar');
  });
});
