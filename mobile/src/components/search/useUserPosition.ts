import * as Location from 'expo-location';
import { useCallback, useRef, useState } from 'react';

import type { Point } from './filters';

// 'idle': not asked yet. The permission is asked only by request(), which the search screen calls
// when a filter needs the position (a radius or the sort by distance), never before.
// 'denied': refused, but it can be asked again. 'blocked': refused for good, only the phone
// settings can change it. 'failed': allowed, but no position could be read.
export type PositionStatus = 'idle' | 'loading' | 'ready' | 'denied' | 'blocked' | 'failed';

const TIMEOUT_MS = 10_000;

export function useUserPosition() {
  const [status, setStatus] = useState<PositionStatus>('idle');
  const [point, setPoint] = useState<Point | null>(null);
  const running = useRef(false);

  const request = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    setStatus('loading');
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) {
        setStatus(permission.canAskAgain ? 'denied' : 'blocked');
        return;
      }
      // The last known position is instant; otherwise read a fresh one (with a time limit).
      const known = await Location.getLastKnownPositionAsync();
      const position =
        known ??
        (await Promise.race([
          Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error('timeout')), TIMEOUT_MS),
          ),
        ]));
      setPoint({ lat: position.coords.latitude, lng: position.coords.longitude });
      setStatus('ready');
    } catch {
      setStatus('failed');
    } finally {
      running.current = false;
    }
  }, []);

  return { status, point, request };
}
