import NetInfo, { type NetInfoState } from '@react-native-community/netinfo';
import { useSyncExternalStore } from 'react';

// Is the phone online? One shared answer for the whole app (the offline banner, the send buttons).
// Offline means: no connection at all, or a connection with no internet behind it. While NetInfo has
// not answered yet (both values null), we assume online so the banner does not flash at start-up.

export function isOnlineState(state: Pick<NetInfoState, 'isConnected' | 'isInternetReachable'>) {
  return state.isConnected !== false && state.isInternetReachable !== false;
}

let online = true;
let unsubscribeNetInfo: (() => void) | null = null;
const listeners = new Set<() => void>();

function onNetInfo(state: NetInfoState) {
  const next = isOnlineState(state);
  if (next === online) return;
  online = next;
  listeners.forEach((listener) => listener());
}

// NetInfo listens only while at least one component uses the answer.
export function subscribeOnline(listener: () => void): () => void {
  listeners.add(listener);
  if (unsubscribeNetInfo === null) unsubscribeNetInfo = NetInfo.addEventListener(onNetInfo);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && unsubscribeNetInfo !== null) {
      unsubscribeNetInfo();
      unsubscribeNetInfo = null;
    }
  };
}

export function getOnline(): boolean {
  return online;
}

// For a screen: `const online = useIsOnline();` then `disabled={!online}` on the send button.
export function useIsOnline(): boolean {
  return useSyncExternalStore(subscribeOnline, getOnline, getOnline);
}

// For tests: forget what was learned.
export function resetConnectivityForTests() {
  unsubscribeNetInfo?.();
  unsubscribeNetInfo = null;
  listeners.clear();
  online = true;
}
