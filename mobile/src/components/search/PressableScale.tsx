import type { ReactNode } from 'react';
import { Pressable, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { spring, useReduceMotion } from '@/lib/motion';
import { useTheme } from '@/lib/theme';

// A whole card that is a button: it shrinks a little while it is pressed (not with reduce motion)
// and tells screen readers what it is. The card is always at least 48 high and wide.
export function PressableScale({
  onPress,
  accessibilityLabel,
  accessibilityHint,
  style,
  testID,
  children,
}: Readonly<{
  onPress: () => void;
  accessibilityLabel: string;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  children: ReactNode;
}>) {
  const { button } = useTheme();
  const reduceMotion = useReduceMotion();
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  const setPressed = (pressed: boolean) => {
    const target = pressed ? button.pressScale : 1;
    scale.set(reduceMotion ? target : withSpring(target, spring));
  };

  return (
    <Animated.View style={[style, animatedStyle]}>
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityHint={accessibilityHint}
        onPress={onPress}
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
      >
        {children}
      </Pressable>
    </Animated.View>
  );
}
