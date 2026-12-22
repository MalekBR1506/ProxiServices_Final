import type { ComponentProps } from 'react';
import type { Stack } from 'expo-router';

import { dur, useReduceMotion } from '@/lib/motion';
import { useTheme } from '@/lib/theme';

// Screen transitions (M18), with the tokens of lib/motion.ts:
// - a screen that opens on top of another fades in during `dur.fast` (250 ms): short, no slide;
// - a tab change is instant (`TAB_ANIMATION`), the pill of the tab bar is the only movement;
// - with "reduce motion" on, nothing moves: no animation at all.
type StackOptions = NonNullable<ComponentProps<typeof Stack>['screenOptions']>;
type StackScreenOptions = Extract<StackOptions, object>;

export const TAB_ANIMATION = 'none';

export function stackTransition(reduceMotion: boolean): {
  animation: 'fade' | 'none';
  animationDuration: number;
} {
  return reduceMotion
    ? { animation: 'none', animationDuration: 0 }
    : { animation: 'fade', animationDuration: dur.fast };
}

// The options of every Stack of the app: no header, the background of the theme, the transition above.
export function useStackScreenOptions(): StackScreenOptions {
  const { colors } = useTheme();
  const reduceMotion = useReduceMotion();
  return {
    headerShown: false,
    contentStyle: { backgroundColor: colors.background },
    ...stackTransition(reduceMotion),
  };
}
