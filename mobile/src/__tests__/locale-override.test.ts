import Constants, { ExecutionEnvironment } from 'expo-constants';
import { I18nManager } from 'react-native';

import { applyDevRtl, getAppLocale, getDevLocaleOverride } from '@/lib/locale';

const globals = globalThis as unknown as { __DEV__: boolean };
const originalDev = globals.__DEV__;
const originalEnv = process.env.EXPO_PUBLIC_DEV_LOCALE;

function setOverride(value: string | undefined) {
  if (value === undefined) delete process.env.EXPO_PUBLIC_DEV_LOCALE;
  else process.env.EXPO_PUBLIC_DEV_LOCALE = value;
}

describe('dev locale override', () => {
  let allowRTL: jest.SpyInstance;
  let forceRTL: jest.SpyInstance;

  beforeEach(() => {
    globals.__DEV__ = true;
    allowRTL = jest.spyOn(I18nManager, 'allowRTL').mockImplementation(() => {});
    forceRTL = jest.spyOn(I18nManager, 'forceRTL').mockImplementation(() => {});
  });

  afterEach(() => {
    globals.__DEV__ = originalDev;
    setOverride(originalEnv);
    jest.restoreAllMocks();
  });

  it('is off when the variable is unset or invalid', () => {
    setOverride(undefined);
    expect(getDevLocaleOverride()).toBeNull();
    setOverride('de');
    expect(getDevLocaleOverride()).toBeNull();
  });

  it('accepts ar, en and fr', () => {
    for (const value of ['ar', 'en', 'fr'] as const) {
      setOverride(value);
      expect(getDevLocaleOverride()).toBe(value);
      expect(getAppLocale()).toBe(value);
    }
  });

  it('never applies in production', () => {
    globals.__DEV__ = false;
    setOverride('ar');
    expect(getDevLocaleOverride()).toBeNull();
    applyDevRtl();
    expect(allowRTL).not.toHaveBeenCalled();
    expect(forceRTL).not.toHaveBeenCalled();
  });

  it('turns RTL on for ar', () => {
    setOverride('ar');
    applyDevRtl();
    expect(allowRTL).toHaveBeenCalledWith(true);
    expect(forceRTL).toHaveBeenCalledWith(true);
  });

  it('warns in Expo Go that the layout will not be mirrored, and only there', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    setOverride('ar');

    jest.replaceProperty(Constants, 'executionEnvironment', ExecutionEnvironment.StoreClient);
    applyDevRtl();
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][0]).toMatch(/Expo Go/);
    // The flags are still set, for a development build.
    expect(forceRTL).toHaveBeenCalledWith(true);

    warn.mockClear();
    jest.replaceProperty(Constants, 'executionEnvironment', ExecutionEnvironment.Standalone);
    applyDevRtl();
    expect(warn).not.toHaveBeenCalled();

    setOverride('en');
    jest.replaceProperty(Constants, 'executionEnvironment', ExecutionEnvironment.StoreClient);
    applyDevRtl();
    expect(warn).not.toHaveBeenCalled();
  });

  it('turns RTL off for en and fr', () => {
    for (const value of ['en', 'fr']) {
      forceRTL.mockClear();
      setOverride(value);
      applyDevRtl();
      expect(forceRTL).toHaveBeenCalledWith(false);
    }
  });
});
