import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useRef, useState } from 'react';

import { addRecent, parseRecent, RECENT_KEY } from './recent';

async function readStored(): Promise<string[]> {
  try {
    return parseRecent(await AsyncStorage.getItem(RECENT_KEY));
  } catch {
    return [];
  }
}

// The recent searches, kept on the phone with AsyncStorage. Any storage error is swallowed: the
// list is then just empty or not saved, and the search itself is never blocked.
export function useRecentSearches() {
  const [recent, setRecent] = useState<string[]>([]);
  // The writes run one after the other, so two quick saves can not overwrite each other.
  const queue = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    let active = true;
    void readStored().then((stored) => {
      if (active) setRecent(stored);
    });
    return () => {
      active = false;
    };
  }, []);

  const add = useCallback((text: string) => {
    queue.current = queue.current.then(async () => {
      const next = addRecent(await readStored(), text);
      setRecent(next);
      try {
        await AsyncStorage.setItem(RECENT_KEY, JSON.stringify(next));
      } catch {
        // Not saved: the list still shows until the app closes.
      }
    });
  }, []);

  const clear = useCallback(() => {
    setRecent([]);
    queue.current = queue.current.then(async () => {
      try {
        await AsyncStorage.removeItem(RECENT_KEY);
      } catch {
        // Nothing to do: the list is already empty on screen.
      }
    });
  }, []);

  return { recent, add, clear };
}
