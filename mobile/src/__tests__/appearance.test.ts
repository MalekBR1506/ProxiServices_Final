import { Appearance } from 'react-native';

import {
  APPEARANCE_KEY,
  isAppearanceChoice,
  loadAppearance,
  setAppearance,
  toColorScheme,
} from '@/lib/appearance';

// expo-secure-store replaced by a Map: same functions, nothing is written to a phone.
const mockStore = new Map<string, string>();
let mockFail = false;
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async (key: string) => {
    if (mockFail) throw new Error('keystore unavailable');
    return mockStore.get(key) ?? null;
  }),
  setItemAsync: jest.fn(async (key: string, value: string) => {
    if (mockFail) throw new Error('keystore unavailable');
    mockStore.set(key, value);
  }),
}));

const setColorScheme = jest.spyOn(Appearance, 'setColorScheme').mockImplementation(() => {});

beforeEach(() => {
  mockStore.clear();
  mockFail = false;
  setColorScheme.mockClear();
});

describe('appearance choice', () => {
  it('accepts only system, light and dark', () => {
    expect(['system', 'light', 'dark'].every(isAppearanceChoice)).toBe(true);
    for (const bad of ['auto', 'DARK', '', null, undefined, 1]) {
      expect(isAppearanceChoice(bad)).toBe(false);
    }
  });

  it('maps system to auto so the app follows the phone again', () => {
    expect(toColorScheme('system')).toBe('auto');
    expect(toColorScheme('light')).toBe('light');
    expect(toColorScheme('dark')).toBe('dark');
  });
});

describe('saving and restoring the choice', () => {
  it('applies the choice at once and saves it', async () => {
    await setAppearance('dark');
    expect(setColorScheme).toHaveBeenLastCalledWith('dark');
    expect(mockStore.get(APPEARANCE_KEY)).toBe('dark');
  });

  it('applies the saved choice when the app starts (survives a restart)', async () => {
    mockStore.set(APPEARANCE_KEY, 'light');
    await expect(loadAppearance()).resolves.toBe('light');
    expect(setColorScheme).toHaveBeenLastCalledWith('light');
  });

  it('follows the phone when nothing is saved', async () => {
    await expect(loadAppearance()).resolves.toBe('system');
    expect(setColorScheme).toHaveBeenLastCalledWith('auto');
  });

  it('follows the phone again after choosing Système', async () => {
    await setAppearance('dark');
    await setAppearance('system');
    expect(setColorScheme).toHaveBeenLastCalledWith('auto');
    expect(mockStore.get(APPEARANCE_KEY)).toBe('system');
  });

  it('ignores a damaged saved value', async () => {
    mockStore.set(APPEARANCE_KEY, 'purple');
    await expect(loadAppearance()).resolves.toBe('system');
    expect(setColorScheme).toHaveBeenLastCalledWith('auto');
  });

  it('never throws when the phone storage fails', async () => {
    mockFail = true;
    await expect(loadAppearance()).resolves.toBe('system');
    await expect(setAppearance('dark')).resolves.toBeUndefined();
    expect(setColorScheme).toHaveBeenLastCalledWith('dark');
  });
});

describe('one source of truth', () => {
  // Same way as auth-routes.test.ts: the real fs, typed by hand (the project loads no @types/node).
  const fs = jest.requireActual<{
    readdirSync: (
      dir: string,
      options: { withFileTypes: true },
    ) => { name: string; isDirectory(): boolean }[];
    readFileSync: (file: string, encoding: 'utf8') => string;
  }>('fs');

  // Two places forcing the colour scheme would fight each other: only lib/appearance.ts may do it.
  it('no other file calls Appearance.setColorScheme', () => {
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = `${dir}/${entry.name}`;
        if (entry.isDirectory()) {
          if (entry.name !== '__tests__') walk(full);
        } else if (/\.tsx?$/.test(entry.name) && full !== 'src/lib/appearance.ts') {
          if (fs.readFileSync(full, 'utf8').includes('setColorScheme')) offenders.push(full);
        }
      }
    };
    walk('src');
    expect(offenders).toEqual([]);
  });
});
