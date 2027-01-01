import { useEffect, type ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { dur, ease, useReduceMotion } from '@/lib/motion';
import { SKELETON_PULSE_MIN_OPACITY, skeletonBlockStyle, type SkeletonShape } from '@/lib/skeleton';
import { useTheme } from '@/lib/theme';

// Placeholders shaped like the content that is coming, while a screen's first load runs
// (skill proxiservice-screen, "Required states"). Build them with the sizes and gaps of the real
// layout, so nothing jumps when the data arrives:
//
//   <Skeleton label="Chargement des artisans">
//     <SkeletonBlock circle width={56} />
//     <SkeletonBlock width="60%" height={16} />
//   </Skeleton>
//
// One <Skeleton> per area: it pulses once for all its blocks (opacity only, so long lists stay
// smooth) and stays still when the phone has reduce motion on. Screen readers hear one busy
// progress bar with the label, never the blocks.

export type SkeletonProps = Readonly<{
  // Read by screen readers. Default: "Chargement".
  label?: string;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}>;

export function Skeleton({ label, children, style, testID }: SkeletonProps) {
  const reduceMotion = useReduceMotion();
  const pulse = useSharedValue(1);

  useEffect(() => {
    if (reduceMotion) {
      pulse.set(1);
      return;
    }
    const step = { duration: dur.slow, easing: ease };
    pulse.set(
      withRepeat(
        withSequence(withTiming(SKELETON_PULSE_MIN_OPACITY, step), withTiming(1, step)),
        -1,
      ),
    );
  }, [reduceMotion, pulse]);

  const pulseStyle = useAnimatedStyle(() => ({ opacity: pulse.get() }));

  return (
    <Animated.View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label ?? 'Chargement'}
      accessibilityState={{ busy: true }}
      testID={testID}
      style={[style, pulseStyle]}
    >
      {children}
    </Animated.View>
  );
}

export type SkeletonBlockProps = SkeletonShape & Readonly<{ style?: StyleProp<ViewStyle> }>;

// One still block. Default: full width, 16 high, the thumbnail corner radius.
export function SkeletonBlock({ style, ...shape }: SkeletonBlockProps) {
  const { colors, spacing, radius } = useTheme();
  const size = skeletonBlockStyle(shape, {
    height: spacing.lg,
    radius: radius.thumbnail,
    fullRadius: radius.full,
  });
  return <View style={[{ backgroundColor: colors.surfaceAlt }, size, style]} />;
}
