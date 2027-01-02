import NetInfo, { type NetInfoState } from '@react-native-community/netinfo';
import { AppState, type AppStateStatus } from 'react-native';

import {
  getOnline,
  isOnlineState,
  OFFLINE_DELAY_MS,
  resetConnectivityForTests,
  subscribeOnline,
} from '@/lib/connectivity';
import { offlineMessage } from '@/lib/error-messages';

jest.mock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: { addEventListener: jest.fn(), refresh: jest.fn() },
}));

const addEventListener = jest.mocked(NetInfo.addEventListener);
const refresh = jest.mocked(NetInfo.refresh);

// Plays the part of the operating system: keeps the callback of AppState so a test can send a change.
function fakeAppState() {
  let callback: (status: AppStateStatus) => void = () => undefined;
  const remove = jest.fn();
  const spy = jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
    callback = listener;
    return { remove };
  });
  spy.mockClear();
  return { send: (status: AppStateStatus) => callback(status), remove, spy };
}

// Plays the part of NetInfo: keeps the callback of the app so a test can send a network state.
function fakeNetInfo() {
  let callback: (state: NetInfoState) => void = () => undefined;
  const stop = jest.fn();
  addEventListener.mockImplementation((listener) => {
    callback = listener;
    return stop;
  });
  const send = (isConnected: boolean | null, isInternetReachable: boolean | null) =>
    callback({ isConnected, isInternetReachable } as NetInfoState);
  return { send, stop };
}

beforeEach(() => {
  jest.useFakeTimers();
  resetConnectivityForTests();
  addEventListener.mockReset();
  refresh.mockReset().mockResolvedValue({} as NetInfoState);
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('isOnlineState', () => {
  it('is online when connected and the internet is reachable', () => {
    expect(isOnlineState({ isConnected: true, isInternetReachable: true })).toBe(true);
  });

  it('is offline with no connection, or a connection with no internet', () => {
    expect(isOnlineState({ isConnected: false, isInternetReachable: false })).toBe(false);
    expect(isOnlineState({ isConnected: false, isInternetReachable: null })).toBe(false);
    expect(isOnlineState({ isConnected: true, isInternetReachable: false })).toBe(false);
  });

  it('assumes online while NetInfo does not know yet', () => {
    expect(isOnlineState({ isConnected: null, isInternetReachable: null })).toBe(true);
    expect(isOnlineState({ isConnected: true, isInternetReachable: null })).toBe(true);
  });
});

describe('the shared online answer', () => {
  it('starts online, so the banner is hidden', () => {
    expect(getOnline()).toBe(true);
  });

  it('goes offline after the delay, and back online at once', () => {
    const net = fakeNetInfo();
    fakeAppState();
    const seen: boolean[] = [];
    subscribeOnline(() => seen.push(getOnline()));

    net.send(true, true);
    expect(getOnline()).toBe(true);

    net.send(false, false);
    // Not believed yet.
    expect(getOnline()).toBe(true);
    jest.advanceTimersByTime(OFFLINE_DELAY_MS);
    expect(getOnline()).toBe(false);

    net.send(true, true);
    expect(getOnline()).toBe(true);

    // Only real changes wake the screens.
    expect(seen).toEqual([false, true]);
  });

  it('waits 2.5 seconds: offline for less than that never shows', () => {
    const net = fakeNetInfo();
    fakeAppState();
    const listener = jest.fn();
    subscribeOnline(listener);

    net.send(true, false);
    jest.advanceTimersByTime(OFFLINE_DELAY_MS - 1);
    expect(getOnline()).toBe(true);
    net.send(true, true);
    jest.advanceTimersByTime(OFFLINE_DELAY_MS * 2);

    expect(getOnline()).toBe(true);
    expect(listener).not.toHaveBeenCalled();
  });

  it('shows offline exactly when the delay is over', () => {
    const net = fakeNetInfo();
    fakeAppState();
    subscribeOnline(() => undefined);

    net.send(false, null);
    jest.advanceTimersByTime(OFFLINE_DELAY_MS - 1);
    expect(getOnline()).toBe(true);
    jest.advanceTimersByTime(1);
    expect(getOnline()).toBe(false);
  });

  it('keeps one timer for several offline answers in a row', () => {
    const net = fakeNetInfo();
    fakeAppState();
    const listener = jest.fn();
    subscribeOnline(listener);

    net.send(false, false);
    jest.advanceTimersByTime(1000);
    net.send(false, null);
    net.send(true, false);
    jest.advanceTimersByTime(1500);

    // 2.5 s after the FIRST answer, not after the last one.
    expect(getOnline()).toBe(false);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(jest.getTimerCount()).toBe(0);
  });

  it('does not wake the screens twice for the same state', () => {
    const net = fakeNetInfo();
    fakeAppState();
    const listener = jest.fn();
    subscribeOnline(listener);
    net.send(false, false);
    net.send(false, null);
    jest.advanceTimersByTime(OFFLINE_DELAY_MS);
    net.send(false, false);
    jest.advanceTimersByTime(OFFLINE_DELAY_MS);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('listens to NetInfo and the app state once, and stops when nobody uses them', () => {
    const net = fakeNetInfo();
    const app = fakeAppState();
    const first = subscribeOnline(() => undefined);
    const second = subscribeOnline(() => undefined);
    expect(addEventListener).toHaveBeenCalledTimes(1);
    expect(app.spy).toHaveBeenCalledTimes(1);
    first();
    expect(net.stop).not.toHaveBeenCalled();
    second();
    expect(net.stop).toHaveBeenCalledTimes(1);
    expect(app.remove).toHaveBeenCalledTimes(1);
  });

  it('forgets a waiting offline answer when nobody uses it any more', () => {
    const net = fakeNetInfo();
    fakeAppState();
    const stop = subscribeOnline(() => undefined);
    net.send(false, false);
    expect(jest.getTimerCount()).toBe(1);
    stop();
    expect(jest.getTimerCount()).toBe(0);
  });
});

describe('coming back to the app', () => {
  it('asks NetInfo to check again when the app becomes active', () => {
    fakeNetInfo();
    const app = fakeAppState();
    subscribeOnline(() => undefined);

    app.send('background');
    app.send('inactive');
    expect(refresh).not.toHaveBeenCalled();

    app.send('active');
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('does not show the banner for the false "no internet" of a resume', () => {
    const net = fakeNetInfo();
    const app = fakeAppState();
    const listener = jest.fn();
    subscribeOnline(listener);

    // The phone comes back: NetInfo first says no internet, the check a moment later says online.
    app.send('active');
    net.send(true, false);
    jest.advanceTimersByTime(800);
    net.send(true, true);
    jest.advanceTimersByTime(OFFLINE_DELAY_MS * 2);

    expect(getOnline()).toBe(true);
    expect(listener).not.toHaveBeenCalled();
  });

  it('does not fail when the check itself fails', async () => {
    fakeNetInfo();
    const app = fakeAppState();
    subscribeOnline(() => undefined);
    refresh.mockRejectedValue(new Error('no network'));

    expect(() => app.send('active')).not.toThrow();
    await Promise.resolve();
    expect(getOnline()).toBe(true);
  });
});

describe('banner text', () => {
  it('is the text of the task', () => {
    expect(offlineMessage()).toBe('Pas de connexion internet');
  });
});
