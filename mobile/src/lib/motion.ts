import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import { Easing } from 'react-native-reanimated';

// Atelier motion tokens (docs/design/design-system.md, section 6).

// Screen transitions, fades and reveals.
export const ease = Easing.bezier(0.22, 0.8, 0.2, 1);

// Bottom sheet, segmented pill, day marker, selected slot. Use with withSpring(value, spring).
export const spring = { damping: 18, stiffness: 180 } as const;

// Durations in ms.
export const dur = { fast: 250, base: 400, slow: 750, hero: 900 } as const;

// true when the phone has "reduce motion" on. When true: no parallax, no auto-playing video,
// instant transitions (use duration 0 or skip the animation).
export function useReduceMotion(): boolean {
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      if (active) setReduceMotion(enabled);
    });
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  return reduceMotion;
}
