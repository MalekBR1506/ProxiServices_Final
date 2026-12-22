import type { ReactNode } from 'react';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { spring, useReduceMotion } from '@/lib/motion';
import { TAPPABLE_MIN_HEIGHT, tappableAccessibility } from '@/lib/affordance';
import { useTheme } from '@/lib/theme';

export type CardSize = 'sm' | 'md' | 'lg';

type CardBase = {
  children: ReactNode;
  // Corner radius: sm 20, md 24 (default), lg 26.
  size?: CardSize;
  // Remove the inner padding, for a card that holds a full-width photo or list.
  flush?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  // What happens on a tap, when the label alone does not say it. Only read when the card is pressable.
  accessibilityHint?: string;
};

// A card that does something when pressed must say what, for screen readers.
export type CardProps = Readonly<
  | (CardBase & { onPress?: undefined; accessibilityLabel?: string })
  | (CardBase & { onPress: () => void; accessibilityLabel: string })
>;

// Atelier card: cream surface. With `onPress` it is a button with a small press scale.
export function Card({
  children,
  size = 'md',
  flush = false,
  style,
  onPress,
  accessibilityLabel,
  accessibilityHint,
  testID,
}: CardProps) {
  const { colors, card, button } = useTheme();
  const reduceMotion = useReduceMotion();
  const scale = useSharedValue(1);

  const cardStyle: StyleProp<ViewStyle> = [
    {
      backgroundColor: colors.surface,
      borderRadius: card.radius[size],
      padding: flush ? 0 : card.padding,
      overflow: 'hidden',
    },
    style,
  ];

  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));

  if (!onPress) {
    return (
      <View testID={testID} accessibilityLabel={accessibilityLabel} style={cardStyle}>
        {children}
      </View>
    );
  }

  const setPressed = (pressed: boolean) => {
    const target = pressed ? button.pressScale : 1;
    scale.set(reduceMotion ? target : withSpring(target, spring));
  };

  return (
    <Animated.View style={animatedStyle}>
      <Pressable
        {...tappableAccessibility(accessibilityLabel ?? '', accessibilityHint)}
        testID={testID}
        onPress={onPress}
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        style={[cardStyle, { minHeight: TAPPABLE_MIN_HEIGHT }]}
      >
        {children}
      </Pressable>
    </Animated.View>
  );
}
