import { useEffect, useRef } from 'react';
import type { FlatList } from 'react-native';

import { dur, useReduceMotion } from '@/lib/motion';

const NUDGE = 40;

// Once per run of the app.
let nudged = false;

// The first rail that can move does a short move to the side and back, to show that it can be swiped.
// Not with "reduce motion", and not once the user has swiped it (`cancel`).
export function useRailNudge<T>(canMove: boolean) {
  const ref = useRef<FlatList<T>>(null);
  const touched = useRef(false);
  const reduceMotion = useReduceMotion();

  useEffect(() => {
    if (!canMove || reduceMotion || nudged) return;
    let back: ReturnType<typeof setTimeout> | undefined;
    // The wait lets the screen settle, and "reduce motion" be read.
    const start = setTimeout(() => {
      if (touched.current) return;
      nudged = true;
      ref.current?.scrollToOffset({ offset: NUDGE, animated: true });
      back = setTimeout(() => {
        if (!touched.current) ref.current?.scrollToOffset({ offset: 0, animated: true });
      }, dur.base);
    }, dur.hero);
    return () => {
      clearTimeout(start);
      clearTimeout(back);
    };
  }, [canMove, reduceMotion]);

  const cancel = () => {
    touched.current = true;
  };

  return { ref, cancel };
}
