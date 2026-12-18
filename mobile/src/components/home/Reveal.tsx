import { useEffect, type ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import { dur, ease, useReduceMotion } from '@/lib/motion';
import { useTheme } from '@/lib/theme';

// Entrance of an item: fades in while rising by 24 points (proxiservice-motion, "Screen enter").
// With reduce motion on, the item is simply there.
export function Reveal({
  delay = 0,
  style,
  children,
}: Readonly<{ delay?: number; style?: StyleProp<ViewStyle>; children: ReactNode }>) {
  const { home } = useTheme();
  const reduceMotion = useReduceMotion();
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.set(
      reduceMotion ? 1 : withDelay(delay, withTiming(1, { duration: dur.base, easing: ease })),
    );
  }, [reduceMotion, delay, progress]);

  const rise = home.reveal.rise;
  const animatedStyle = useAnimatedStyle(() => ({
    opacity: progress.get(),
    transform: [{ translateY: (1 - progress.get()) * rise }],
  }));

  return <Animated.View style={[style, animatedStyle]}>{children}</Animated.View>;
}
