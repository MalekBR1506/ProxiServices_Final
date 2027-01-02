import * as Location from 'expo-location';

import { locateMe, type Coordinates } from '@/components/provider/location';

// The wait for the position of the phone: a provider who is leaving must not be blocked by a GPS that
// does not answer.
const POSITION_TIMEOUT_MS = 10000;

// The position of the provider, read ONCE, when they tap "Je suis en route" (Expo Go has no location in
// the background). null when the permission is refused, the position cannot be read in time, or
// anything else goes wrong: the status then changes without an arrival time.
export async function readPositionOnce(): Promise<Coordinates | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), POSITION_TIMEOUT_MS);
  });
  try {
    const result = await Promise.race([locateMe(Location), timeout]);
    return result !== null && result.ok ? result.point : null;
  } finally {
    clearTimeout(timer);
  }
}
