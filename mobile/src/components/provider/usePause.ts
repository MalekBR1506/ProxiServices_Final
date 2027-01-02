import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import {
  endPause,
  fetchPause,
  pauseUntil,
  startPause,
  type PausePreset,
  type PauseState,
} from '@/lib/pause';

// The pause of the logged-in provider, read again each time the screen comes back (the switch is on
// two screens: a change on one shows on the other). `pause` is null until the first answer.
export function usePause() {
  const [pause, setPause] = useState<PauseState | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  useFocusEffect(
    useCallback(() => {
      const controller = new AbortController();
      fetchPause(controller.signal)
        .then((next) => {
          setPause(next);
          setLoadFailed(false);
        })
        .catch(() => {
          if (!controller.signal.aborted) setLoadFailed(true);
        });
      return () => controller.abort();
    }, []),
  );

  // Starts a pause for a preset, or ends it (preset null). Throws the ApiError when it fails.
  const change = async (preset: PausePreset | null) => {
    setBusy(true);
    try {
      const next =
        preset === null ? await endPause() : await startPause(pauseUntil(preset, new Date()));
      setPause(next);
      setLoadFailed(false);
      return next;
    } finally {
      setBusy(false);
    }
  };

  return { pause, loadFailed, busy, change };
}
