import { loginRequest, registerRequest } from '@/components/auth/requests';
import { api } from '@/lib/api';
import { canOpenGroup, homeHref } from '@/lib/auth-routes';

// After a good login or register the screens call signIn(token, user) with this answer, and the root
// layout (guards in lib/auth-routes.ts) opens the tabs of the role. These tests follow the answer of
// the API up to the screen that opens, for the two seed accounts.

const client = {
  id: 'user-1',
  name: 'Amine Gharbi',
  email: 'client@proxiservice.tn',
  phone: '+21622123456',
  role: 'CLIENT',
  createdAt: '2026-12-01T10:00:00.000Z',
};
const provider = {
  ...client,
  id: 'user-2',
  name: 'Sami Trabelsi',
  email: 'provider@proxiservice.tn',
  role: 'PROVIDER',
};

afterEach(() => jest.restoreAllMocks());

describe('after a login', () => {
  it('opens the client tabs for a client', async () => {
    jest.spyOn(api, 'post').mockResolvedValue({ token: 'token-client', user: client });
    const { user } = await loginRequest('client@proxiservice.tn', 'Demo1234');

    expect(homeHref(user)).toBe('/home');
    expect(canOpenGroup(user, 'client')).toBe(true);
    expect(canOpenGroup(user, 'provider')).toBe(false);
  });

  it('opens the provider tabs for a provider', async () => {
    jest.spyOn(api, 'post').mockResolvedValue({ token: 'token-provider', user: provider });
    const { user } = await loginRequest('provider@proxiservice.tn', 'Demo1234');

    expect(homeHref(user)).toBe('/requests');
    expect(canOpenGroup(user, 'provider')).toBe(true);
    expect(canOpenGroup(user, 'client')).toBe(false);
  });

  it('closes the login screens, so the back button can not return to them', async () => {
    jest.spyOn(api, 'post').mockResolvedValue({ token: 'token-client', user: client });
    const { user } = await loginRequest('client@proxiservice.tn', 'Demo1234');

    expect(canOpenGroup(user, 'auth')).toBe(false);
  });
});

describe('after a register', () => {
  it.each([
    ['CLIENT', client, '/home'],
    ['PROVIDER', provider, '/requests'],
  ] as const)('opens the tabs of the chosen role (%s)', async (role, created, destination) => {
    jest.spyOn(api, 'post').mockResolvedValue({ token: 'token', user: created });
    const { user } = await registerRequest(
      {
        name: 'Amine Gharbi',
        email: 'new@proxiservice.tn',
        phone: '22 123 456',
        password: 'Demo1234',
      },
      role,
    );

    expect(user.role).toBe(role);
    expect(homeHref(user)).toBe(destination);
    expect(canOpenGroup(user, 'auth')).toBe(false);
  });
});
