import NetInfo, { type NetInfoState } from '@react-native-community/netinfo';
import { useSyncExternalStore } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

// Is the phone online? One shared answer for the whole app (the offline banner, the send buttons).
// Offline means: no connection at all, or a connection with no internet behind it. While NetInfo has
// not answered yet (both values null), we assume online so the banner does not flash at start-up.
//
// Two things keep the banner from flashing when the app comes back from the background: NetInfo can
// say "no internet" for a moment after a resume (its own check has not finished), so going offline is
// only believed after OFFLINE_DELAY_MS; and the app asks NetInfo to check again as soon as it is
// active. Going back online is never delayed.

export const OFFLINE_DELAY_MS = 2500;

export function isOnlineState(state: Pick<NetInfoState, 'isConnected' | 'isInternetReachable'>) {
  return state.isConnected !== false && state.isInternetReachable !== false;
}

let online = true;
let unsubscribeNetInfo: (() => void) | null = null;
let unsubscribeAppState: (() => void) | null = null;
let offlineTimer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();

function setOnline(next: boolean) {
  if (next === online) return;
  online = next;
  listeners.forEach((listener) => listener());
}

function cancelOfflineTimer() {
  if (offlineTimer === null) return;
  clearTimeout(offlineTimer);
  offlineTimer = null;
}

function onNetInfo(state: NetInfoState) {
  if (isOnlineState(state)) {
    // Back online: at once, and forget an offline answer that was waiting.
    cancelOfflineTimer();
    setOnline(true);
    return;
  }
  // Not online: believe it only if it lasts.
  if (!online || offlineTimer !== null) return;
  offlineTimer = setTimeout(() => {
    offlineTimer = null;
    setOnline(false);
  }, OFFLINE_DELAY_MS);
}

// When the app becomes active again, ask NetInfo for a fresh answer (its last one may be from before
// the app went to the background). A failed check changes nothing.
function onAppState(status: AppStateStatus) {
  if (status !== 'active') return;
  Promise.resolve(NetInfo.refresh()).catch(() => undefined);
}

// NetInfo listens only while at least one component uses the answer.
export function subscribeOnline(listener: () => void): () => void {
  listeners.add(listener);
  if (unsubscribeNetInfo === null) unsubscribeNetInfo = NetInfo.addEventListener(onNetInfo);
  if (unsubscribeAppState === null) {
    const subscription = AppState.addEventListener('change', onAppState);
    unsubscribeAppState = () => subscription.remove();
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) stopListening();
  };
}

function stopListening() {
  unsubscribeNetInfo?.();
  unsubscribeNetInfo = null;
  unsubscribeAppState?.();
  unsubscribeAppState = null;
  cancelOfflineTimer();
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
  stopListening();
  listeners.clear();
  online = true;
}
