import NetInfo, { type NetInfoState } from '@react-native-community/netinfo';

import {
  getOnline,
  isOnlineState,
  resetConnectivityForTests,
  subscribeOnline,
} from '@/lib/connectivity';
import { OFFLINE_MESSAGE } from '@/lib/error-messages';

jest.mock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: { addEventListener: jest.fn() },
}));

const addEventListener = jest.mocked(NetInfo.addEventListener);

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
  resetConnectivityForTests();
  addEventListener.mockReset();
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

  it('goes offline (banner shown) and back online (banner hidden)', () => {
    const net = fakeNetInfo();
    const seen: boolean[] = [];
    subscribeOnline(() => seen.push(getOnline()));

    net.send(true, true);
    expect(getOnline()).toBe(true);

    net.send(false, false);
    expect(getOnline()).toBe(false);

    net.send(true, true);
    expect(getOnline()).toBe(true);

    // Only real changes wake the screens.
    expect(seen).toEqual([false, true]);
  });

  it('does not wake the screens twice for the same state', () => {
    const net = fakeNetInfo();
    const listener = jest.fn();
    subscribeOnline(listener);
    net.send(false, false);
    net.send(false, null);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('listens to NetInfo once, and stops when nobody uses it', () => {
    const net = fakeNetInfo();
    const first = subscribeOnline(() => undefined);
    const second = subscribeOnline(() => undefined);
    expect(addEventListener).toHaveBeenCalledTimes(1);
    first();
    expect(net.stop).not.toHaveBeenCalled();
    second();
    expect(net.stop).toHaveBeenCalledTimes(1);
  });
});

describe('banner text', () => {
  it('is the text of the task', () => {
    expect(OFFLINE_MESSAGE).toBe('Pas de connexion internet');
  });
});
