import { useEffect, useState } from 'react';
import { I18nManager, Pressable, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { haptic } from '@/lib/haptics';
import { spring, useReduceMotion } from '@/lib/motion';
import { useTheme } from '@/lib/theme';

export type SegmentedOption<T extends string = string> = Readonly<{ value: T; label: string }>;

export type SegmentedControlProps<T extends string = string> = Readonly<{
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  // Name of the control for screen readers, for example 'Type de service'.
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}>;

// Segmented control with a pill that slides to the chosen option (docs/design/screens/06-booking-sheet.png).
export function SegmentedControl<T extends string = string>({
  options,
  value,
  onChange,
  accessibilityLabel,
  style,
  testID,
}: SegmentedControlProps<T>) {
  const { colors, typography, segmented, isDark } = useTheme();
  const reduceMotion = useReduceMotion();
  const [width, setWidth] = useState(0);
  const x = useSharedValue(0);

  const count = Math.max(options.length, 1);
  const segmentWidth = Math.max(0, (width - segmented.padding * 2) / count);
  const index = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  );
  const direction = I18nManager.isRTL ? -1 : 1;

  useEffect(() => {
    const target = index * segmentWidth * direction;
    x.set(reduceMotion || width === 0 ? target : withSpring(target, spring));
  }, [index, segmentWidth, direction, reduceMotion, width, x]);

  const pillStyle = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));

  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
      testID={testID}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      style={[
        {
          flexDirection: 'row',
          padding: segmented.padding,
          borderRadius: segmented.radius,
          backgroundColor: colors.surfaceAlt,
        },
        style,
      ]}
    >
      {width > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={[
            {
              position: 'absolute',
              top: segmented.padding,
              bottom: segmented.padding,
              start: segmented.padding,
              width: segmentWidth,
              borderRadius: segmented.pillRadius,
              // Light: cream pill on the sand track. Dark: the `line` token, lighter than the track.
              backgroundColor: isDark ? colors.line : colors.surface,
              ...segmented.pillShadow,
            },
            pillStyle,
          ]}
        />
      ) : null}
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityLabel={option.label}
            accessibilityState={{ selected }}
            onPress={() => {
              if (option.value !== value) haptic('selection');
              onChange(option.value);
            }}
            style={{
              flex: 1,
              height: segmented.itemHeight,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Text
              numberOfLines={1}
              style={[
                typography.bodyStrong,
                {
                  fontSize: segmented.fontSize,
                  color: selected ? colors.text : colors.textMuted,
                },
              ]}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
