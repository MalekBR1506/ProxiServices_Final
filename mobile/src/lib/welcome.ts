import * as SecureStore from 'expo-secure-store';
import { useEffect, useState } from 'react';

// The welcome screen (slides) is shown the first time the app opens, and never again. The phone keeps
// one flag for it. It is not a secret, but it lives in expo-secure-store like the login, so the
// phone has a single place for what the app remembers about the person (AsyncStorage is only for the
// language and the recent searches).
export const WELCOME_SEEN_KEY = 'proxiservice.welcomeSeen';

// True when the welcome was already shown. When the phone can not be read the answer is "seen": the
// person lands on the login instead of being stuck or seeing the slides again and again.
export async function hasSeenWelcome(): Promise<boolean> {
  try {
    return (await SecureStore.getItemAsync(WELCOME_SEEN_KEY)) === '1';
  } catch {
    return true;
  }
}

// Returns false when the flag could not be saved (the slides then show again next time: harmless).
export async function markWelcomeSeen(): Promise<boolean> {
  try {
    await SecureStore.setItemAsync(WELCOME_SEEN_KEY, '1');
    return true;
  } catch {
    return false;
  }
}

// The screen a logged-out person opens first.
export function firstScreen(seen: boolean): '/welcome' | '/login' {
  return seen ? '/login' : '/welcome';
}

// null while the phone is being read (a few milliseconds), then true or false. Nothing is read when
// `enabled` is false (somebody is logged in: the slides are not for them).
export function useWelcomeSeen(enabled: boolean): boolean | null {
  const [seen, setSeen] = useState<boolean | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    void hasSeenWelcome().then((value) => {
      if (active) setSeen(value);
    });
    return () => {
      active = false;
    };
  }, [enabled]);

  return seen;
}
