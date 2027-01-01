import { canOpenGroup, homeHref, ROUTE_GROUPS, type RouteGroup } from '@/lib/auth-routes';
import type { User } from '@/lib/session';

const client: User = {
  id: 'user-1',
  name: 'Amine Gharbi',
  email: 'client@proxiservice.tn',
  phone: '+21622123456',
  role: 'CLIENT',
  createdAt: '2026-12-01T10:00:00.000Z',
};
const provider: User = { ...client, id: 'user-2', name: 'Sami Trabelsi', role: 'PROVIDER' };
const admin: User = {
  ...client,
  id: 'user-3',
  name: 'Admin ProxiService',
  email: 'admin@proxiservice.tn',
  role: 'ADMIN',
};

function opened(user: User | null): RouteGroup[] {
  return ROUTE_GROUPS.filter((group) => canOpenGroup(user, group));
}

describe('homeHref: the first screen', () => {
  it('is the login when nobody is logged in', () => {
    expect(homeHref(null)).toBe('/login');
  });

  it('is the home tab for a client', () => {
    expect(homeHref(client)).toBe('/home');
  });

  it('is the requests tab for a provider', () => {
    expect(homeHref(provider)).toBe('/requests');
  });

  it('is the overview tab for an admin', () => {
    expect(homeHref(admin)).toBe('/overview');
  });

  it('is always in a group that the user may open (no redirect loop)', () => {
    const groupOf = {
      '/login': 'auth',
      '/verify-email': 'verify',
      '/home': 'client',
      '/requests': 'provider',
      '/overview': 'admin',
    } as const;

    for (const user of [null, client, provider, admin]) {
      expect(canOpenGroup(user, groupOf[homeHref(user)])).toBe(true);
    }
  });
});

describe('canOpenGroup: who may open what', () => {
  it('logged out: only (auth)', () => {
    expect(opened(null)).toEqual(['auth']);
  });

  it('client: the client tabs and the shared screens, nothing else', () => {
    expect(opened(client)).toEqual(['client', 'app']);
  });

  it('provider: the provider tabs and the shared screens, nothing else', () => {
    expect(opened(provider)).toEqual(['provider', 'app']);
  });

  it('admin: the admin tabs, the admin screens and the shared screens, nothing else', () => {
    expect(opened(admin)).toEqual(['admin', 'admin-screens', 'app']);
  });

  it('a client can not open the provider tabs, and a provider can not open the client tabs', () => {
    expect(canOpenGroup(client, 'provider')).toBe(false);
    expect(canOpenGroup(provider, 'client')).toBe(false);
  });

  it('only an admin can open the admin tabs', () => {
    expect(canOpenGroup(admin, 'admin')).toBe(true);
    for (const user of [null, client, provider]) {
      expect(canOpenGroup(user, 'admin')).toBe(false);
    }
  });

  it('an admin can not open the client tabs or the provider tabs, and nobody else can open them either', () => {
    expect(canOpenGroup(admin, 'client')).toBe(false);
    expect(canOpenGroup(admin, 'provider')).toBe(false);
  });

  it('the admin screens (history of the actions) open for an admin only: a client, a provider or nobody is redirected', () => {
    expect(canOpenGroup(admin, 'admin-screens')).toBe(true);
    for (const user of [null, client, provider]) {
      expect(canOpenGroup(user, 'admin-screens')).toBe(false);
    }
  });

  it('the admin screens follow the admin tabs exactly: nobody opens one without the other', () => {
    for (const user of [null, client, provider, admin]) {
      expect(canOpenGroup(user, 'admin-screens')).toBe(canOpenGroup(user, 'admin'));
    }
  });

  it('a logged-in user can not open the login screens', () => {
    expect(canOpenGroup(client, 'auth')).toBe(false);
    expect(canOpenGroup(provider, 'auth')).toBe(false);
    expect(canOpenGroup(admin, 'auth')).toBe(false);
  });

  it('the shared screens (provider/[id], booking, chat, review, ui-kit) are for any logged-in user and closed when logged out', () => {
    expect(canOpenGroup(client, 'app')).toBe(true);
    expect(canOpenGroup(provider, 'app')).toBe(true);
    expect(canOpenGroup(admin, 'app')).toBe(true);
    expect(canOpenGroup(null, 'app')).toBe(false);
  });

  it('lists every group of the app', () => {
    expect([...ROUTE_GROUPS]).toEqual([
      'auth',
      'client',
      'provider',
      'admin',
      'admin-screens',
      'app',
      'verify',
    ]);
  });
});

// The rule "a new screen is protected by default" only holds if every screen is inside a group
// that the root layout guards. A file directly in src/app/ would be open to everybody.
// (The test reads the folder from mobile/, where `npm test` runs. No @types/node is declared here,
// so the two Node modules are typed by hand.)
describe('the folder src/app', () => {
  const fs = jest.requireActual<{
    readdirSync(
      path: string,
      options: { withFileTypes: true },
    ): { name: string; isDirectory(): boolean }[];
    existsSync(path: string): boolean;
    readFileSync(path: string, encoding: 'utf8'): string;
  }>('fs');
  const entries = fs.readdirSync('src/app', { withFileTypes: true });

  it('has no screen at the root: only the layout, the index and the guarded groups', () => {
    const allowedFiles = ['_layout.tsx', 'index.tsx', '+not-found.tsx'];
    const groups = ROUTE_GROUPS.map((group) => `(${group})`);

    const unexpected = entries
      .filter((entry) =>
        entry.isDirectory() ? !groups.includes(entry.name) : !allowedFiles.includes(entry.name),
      )
      .map((entry) => entry.name);

    expect(unexpected).toEqual([]);
  });

  it('has a folder for each group that the root layout guards', () => {
    const folders = entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name);

    for (const group of ROUTE_GROUPS) {
      expect(folders).toContain(`(${group})`);
    }
  });

  it('gives each group its own layout', () => {
    for (const group of ROUTE_GROUPS) {
      expect(fs.existsSync(`src/app/(${group})/_layout.tsx`)).toBe(true);
    }
  });

  it('keeps the history of the admin actions in (admin-screens): admin only, never in a shared group', () => {
    expect(fs.existsSync('src/app/(admin-screens)/history.tsx')).toBe(true);
    for (const wrong of ['(app)', '(admin)', '(client)', '(provider)', '(auth)']) {
      expect(fs.existsSync(`src/app/${wrong}/history.tsx`)).toBe(false);
    }
    expect(fs.existsSync('src/app/history.tsx')).toBe(false);
  });

  it('keeps the history screen out of the tab bar: no hidden tab in the admin layout', () => {
    const layout = fs.readFileSync('src/app/(admin)/_layout.tsx', 'utf8');

    expect(layout).not.toMatch(/history|hidden|href/);
  });

  it('keeps the UI kit preview in (app): closed when logged out', () => {
    expect(fs.existsSync('src/app/(app)/ui-kit.tsx')).toBe(true);
    expect(fs.existsSync('src/app/ui-kit.tsx')).toBe(false);
  });
});

describe('an email that is not verified', () => {
  const unverified: User = { ...client, emailVerified: false };

  it('opens the code screen and nothing else', () => {
    expect(opened(unverified)).toEqual(['verify']);
    expect(opened({ ...provider, emailVerified: false })).toEqual(['verify']);
    expect(homeHref(unverified)).toBe('/verify-email');
  });

  it('closes the code screen once verified, or when the field is not known', () => {
    expect(canOpenGroup({ ...client, emailVerified: true }, 'verify')).toBe(false);
    expect(canOpenGroup(client, 'verify')).toBe(false);
  });
});
