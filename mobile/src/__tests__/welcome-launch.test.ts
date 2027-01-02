import * as SecureStore from 'expo-secure-store';

import { homeHref } from '@/lib/auth-routes';
import type { User } from '@/lib/session';
import { firstScreen, hasSeenWelcome, markWelcomeSeen } from '@/lib/welcome';

// First launch against later launches (I31). The phone is replaced by a small in-memory store, so a
// "launch" is: read the flag, choose the first screen, and (on the welcome screen) save the flag.
// The screens are not rendered (the project has no render library): what they do is checked on their
// source, the way the security test does for the API routes.

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));

const store = jest.mocked(SecureStore);
let phone: Map<string, string>;

beforeEach(() => {
  phone = new Map();
  store.getItemAsync.mockImplementation((key) => Promise.resolve(phone.get(key) ?? null));
  store.setItemAsync.mockImplementation((key, value) => {
    phone.set(key, value);
    return Promise.resolve();
  });
});

afterEach(() => {
  jest.resetAllMocks();
});

const user = (role: User['role']): User => ({
  id: 'u1',
  name: 'Sami',
  email: 'sami@example.com',
  phone: '+21622123456',
  role,
  createdAt: '2026-12-01T10:00:00.000Z',
});

// What app/index.tsx decides: somebody logged in goes home, otherwise the flag chooses.
async function firstRoute(current: User | null): Promise<string> {
  if (current !== null) return homeHref(current);
  return firstScreen(await hasSeenWelcome());
}

describe('the first screen of a launch', () => {
  it('first launch: the welcome slides; then the flag is saved and every later launch opens the login', async () => {
    expect(await firstRoute(null)).toBe('/welcome');

    // The welcome screen saves the flag as soon as it opens.
    expect(await markWelcomeSeen()).toBe(true);

    expect(await firstRoute(null)).toBe('/login');
    expect(await firstRoute(null)).toBe('/login');
  });

  it('somebody who is logged in goes to their home, the slides are not for them', async () => {
    expect(await firstRoute(user('CLIENT'))).toBe('/home');
    expect(await firstRoute(user('PROVIDER'))).toBe('/requests');
    expect(await firstRoute(user('ADMIN'))).toBe('/overview');
    // Their own launch did not save the flag, and did not even read it.
    expect(store.getItemAsync).not.toHaveBeenCalled();
    expect(phone.size).toBe(0);
  });

  it('after a logout the login opens, and the slides come back only if they were never shown', async () => {
    expect(await firstRoute(user('CLIENT'))).toBe('/home');
    // Logging out does not touch the flag.
    expect(await firstRoute(null)).toBe('/welcome');

    await markWelcomeSeen();
    expect(await firstRoute(null)).toBe('/login');
  });

  it('a phone that can not be read opens the login, and a damaged value shows the slides once more', async () => {
    store.getItemAsync.mockRejectedValueOnce(new Error('locked'));
    expect(await firstRoute(null)).toBe('/login');

    phone.set('proxiservice.welcomeSeen', 'maybe');
    expect(await firstRoute(null)).toBe('/welcome');
  });

  it('a flag that could not be saved only means the slides show once more', async () => {
    store.setItemAsync.mockRejectedValueOnce(new Error('full'));
    expect(await markWelcomeSeen()).toBe(false);
    expect(await firstRoute(null)).toBe('/welcome');
  });
});

// `npm test` runs in mobile/. No @types/node is declared here, so `fs` is typed by hand (as in
// auth-routes.test.ts).
const fs = jest.requireActual<{ readFileSync(path: string, encoding: 'utf8'): string }>('fs');
const src = (path: string) => fs.readFileSync(`src/${path}`, 'utf8');

describe('the screens of the first launch', () => {
  it('the welcome screen is in the (auth) group, so a logged-in user can not open it', () => {
    const welcome = src('app/(auth)/welcome.tsx');
    expect(welcome).toContain('<WelcomeSlides />');
    // scroll={false} needs flex: 1 on its content, or the blocks of the slides get a height of 0.
    expect(welcome).toMatch(/scroll=\{false\}\s+contentStyle=\{\{ flex: 1 \}\}/);
  });

  it('saves the flag when the person picks an account button, not when the slides open', () => {
    expect(src('app/(auth)/welcome.tsx')).not.toContain('markWelcomeSeen');
    const slides = src('components/auth/WelcomeSlides.tsx');
    expect(slides).toContain('markWelcomeSeen()');
    expect(slides).toContain("choose('/login')");
    expect(slides).toContain("choose('/register')");
    // "Passer" only moves to the last slide: it does not count as seen.
    expect(slides).toMatch(/const skip = \(\) => setIndex\(LAST_SLIDE\);/);
  });

  it('the logo is the shared one (authStrings.logo), not a drawing of its own', () => {
    const slides = src('components/auth/WelcomeSlides.tsx');
    expect(slides).toContain('authStrings.logo');
    expect(slides).not.toContain('Feather');
  });

  it('the account choice goes to the login and to the sign-up, with no way to browse without an account', () => {
    const slides = src('components/auth/WelcomeSlides.tsx');
    expect(slides).toContain('router.replace(href)');
    expect(slides).toContain("choose('/login')");
    expect(slides).toContain("choose('/register')");
    // "Passer" jumps to the last slide (the choice), it does not leave the screen.
    expect(slides).toContain('setIndex(LAST_SLIDE)');
    expect(slides).not.toMatch(/router\.(replace|push)\('\/(home|search|requests)/);
  });

  it('the way back links: the login offers the sign-up and the sign-up offers the login', () => {
    expect(src('app/(auth)/login.tsx')).toMatch(/href="\/register"/);
    expect(src('app/(auth)/login.tsx')).toContain('authStrings.loginNoAccount');
    const register = src('app/(auth)/register.tsx');
    expect(register).toMatch(/href="\/login"/);
    expect(register).toContain('authStrings.registerHaveAccount');
    expect(register).toContain('authStrings.registerLogin');
  });

  it('the index route only reads the flag when nobody is logged in', () => {
    const index = src('app/index.tsx');
    expect(index).toContain('useWelcomeSeen(user === null)');
    expect(index).toContain('firstScreen(seen)');
  });
});
