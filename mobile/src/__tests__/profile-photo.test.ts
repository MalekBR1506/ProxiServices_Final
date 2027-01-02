import { api, ApiError, configureApi } from '@/lib/api';

import {
  AVATAR_QUALITY,
  AVATAR_SIDE,
  avatarForm,
  deleteAvatar,
  photoErrorKey,
  squareCrop,
  uploadAvatar,
} from '@/lib/profile-photo';

// The native module is not there in Jest: a File only remembers its uri.
jest.mock('expo-file-system', () => ({
  File: function File(this: { uri: string }, uri: string) {
    this.uri = uri;
  },
}));

const API = 'http://192.168.1.20:3000';
const fetchMock = jest.fn();

function answer(status: number, body: unknown) {
  fetchMock.mockResolvedValue({
    status,
    ok: status >= 200 && status < 300,
    text: async () => JSON.stringify(body),
  });
}

beforeEach(() => {
  fetchMock.mockReset();
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  process.env.EXPO_PUBLIC_API_URL = API;
  configureApi({ getToken: () => 'token-1', onUnauthorized: jest.fn() });
});

afterAll(() => {
  delete process.env.EXPO_PUBLIC_API_URL;
  configureApi(null);
});

describe('squareCrop', () => {
  it('keeps the square in the middle of a portrait or a landscape picture', () => {
    expect(squareCrop({ width: 3000, height: 4000 })).toEqual({
      originX: 0,
      originY: 500,
      width: 3000,
      height: 3000,
    });
    expect(squareCrop({ width: 1920, height: 1080 })).toEqual({
      originX: 420,
      originY: 0,
      width: 1080,
      height: 1080,
    });
  });

  it('keeps a square picture whole, and never goes outside an odd size', () => {
    expect(squareCrop({ width: 512, height: 512 })).toEqual({
      originX: 0,
      originY: 0,
      width: 512,
      height: 512,
    });
    const odd = squareCrop({ width: 101, height: 150 });
    expect(odd.originY + odd.height).toBeLessThanOrEqual(150);
    expect(odd.originX + odd.width).toBeLessThanOrEqual(101);
  });

  it('sends a small, compressed square', () => {
    expect(AVATAR_SIDE).toBe(512);
    expect(AVATAR_QUALITY).toBeGreaterThan(0);
    expect(AVATAR_QUALITY).toBeLessThan(1);
  });
});

describe('uploadAvatar and deleteAvatar', () => {
  it('sends the photo as multipart to PUT /api/account/avatar, without a JSON Content-Type', async () => {
    answer(200, { avatarUrl: `${API}/api/uploads/avatars/a.jpg` });

    expect(await uploadAvatar('file:///cache/avatar.jpg')).toBe(`${API}/api/uploads/avatars/a.jpg`);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${API}/api/account/avatar`);
    expect(init.method).toBe('PUT');
    expect(init.body).toBeInstanceOf(FormData);
    expect(init.headers['Content-Type']).toBeUndefined();
    expect(init.headers.Authorization).toBe('Bearer token-1');
  });

  it('sends the photo as an expo-file-system File (Expo SDK 58 refuses { uri, name, type })', () => {
    const append = jest.spyOn(FormData.prototype, 'append');
    avatarForm('file:///cache/avatar.jpg');
    const [field, file] = append.mock.calls[0] as unknown as [string, { uri: string }];
    expect(field).toBe('photo');
    expect(file.uri).toBe('file:///cache/avatar.jpg');
    expect(file).not.toHaveProperty('name');
    append.mockRestore();
  });

  it('removes the photo with DELETE /api/account/avatar', async () => {
    answer(200, { avatarUrl: null });

    await deleteAvatar();
    expect(fetchMock.mock.calls[0][0]).toBe(`${API}/api/account/avatar`);
    expect(fetchMock.mock.calls[0][1].method).toBe('DELETE');
  });

  it('still sends JSON for an ordinary body', async () => {
    answer(200, {});

    await api.post('/api/x', { a: 1 });
    expect(fetchMock.mock.calls[0][1].headers['Content-Type']).toBe('application/json');
    expect(fetchMock.mock.calls[0][1].body).toBe('{"a":1}');
  });
});

describe('photoErrorKey', () => {
  const failure = (code: string, status = 400) => new ApiError({ status, code, message: 'x' });

  it('gives a message for each problem', () => {
    expect(photoErrorKey(failure('FILE_TOO_LARGE', 413))).toBe('photo.tooLarge');
    expect(photoErrorKey(failure('UNSUPPORTED_FILE_TYPE', 415))).toBe('photo.badType');
    expect(photoErrorKey(failure('NETWORK_ERROR', 0))).toBe('errors.network');
    expect(photoErrorKey(failure('INVALID_RESPONSE', 500))).toBe('photo.failed');
    expect(photoErrorKey(new Error('the manipulator failed'))).toBe('photo.failed');
  });
});
