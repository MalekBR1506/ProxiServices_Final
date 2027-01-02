import { useEffect, useState } from 'react';
import { I18nManager, Text, View, type LayoutChangeEvent } from 'react-native';
import {
  GestureDetector,
  GestureHandlerRootView,
  usePanGesture,
} from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';

import { minTouchTarget, useTheme } from '@/lib/theme';

import {
  moveThumb,
  nearestThumb,
  offsetOf,
  stepThumb,
  valueAt,
  type SliderBounds,
} from './slider-math';

// The slider of the app (R15 radius of the service area, R26 rating / distance / price filters): one
// value, or two for a range. Drag a thumb or tap the track. Built with react-native-gesture-handler
// (the pan) and Reanimated (the thumbs follow the finger on the UI thread), both already in the app.
//
// Accessibility: each thumb is "adjustable" with a label and a value read aloud (`format`), and
// answers the increment / decrement gestures (swipe up / down on iOS, volume keys on Android) and two
// named actions ("Plus" / "Moins") that the screen reader lists. The thumbs are 44 pt touch targets.
//
// The gesture has its own GestureHandlerRootView, so the slider works without wrapping the whole app.

export type SliderProps = Readonly<{
  label: string;
  values: readonly number[];
  onChange: (values: number[]) => void;
  min: number;
  max: number;
  step: number;
  // The value as it is written and read aloud: "12 km", "4,5", "30 DT".
  format: (value: number) => string;
  // The names of the two thumbs of a range, for the screen reader ("Minimum", "Maximum").
  thumbLabels?: readonly [string, string];
  // The names of the two actions for the screen reader.
  increaseLabel: string;
  decreaseLabel: string;
  testID?: string;
}>;

const THUMB = 28;

export function Slider({
  label,
  values,
  onChange,
  min,
  max,
  step,
  format,
  thumbLabels,
  increaseLabel,
  decreaseLabel,
  testID,
}: SliderProps) {
  const { colors, typography, spacing, radius } = useTheme();
  const bounds: SliderBounds = { min, max, step };
  const rtl = I18nManager.isRTL;
  const [width, setWidth] = useState(0);
  // The thumb the finger holds (chosen when the touch starts).
  const [active, setActive] = useState(0);
  const low = useSharedValue(0);
  const high = useSharedValue(0);

  // The thumbs follow the values (and a new width), on the UI thread.
  useEffect(() => {
    low.set(offsetOf(values[0] ?? min, width, bounds));
    high.set(offsetOf(values[1] ?? values[0] ?? min, width, bounds));
  });

  const range = values.length > 1;
  const lowStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: rtl ? -low.get() : low.get() }],
  }));
  const highStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: rtl ? -high.get() : high.get() }],
  }));
  const fillStyle = useAnimatedStyle(() => {
    const start = range ? low.get() : 0;
    const end = range ? high.get() : low.get();
    return { start, width: Math.max(0, end - start) };
  });

  // The pan runs on the JS thread: it turns the finger position into values and calls onChange.
  const pan = usePanGesture({
    runOnJS: true,
    minDistance: 0,
    onBegin: (event) => {
      const value = valueAt(event.x - THUMB / 2, width, bounds, rtl);
      const index = nearestThumb(values, value);
      setActive(index);
      onChange(moveThumb(values, index, value, bounds));
    },
    onUpdate: (event) => {
      onChange(moveThumb(values, active, valueAt(event.x - THUMB / 2, width, bounds, rtl), bounds));
    },
  });

  const onLayout = (event: LayoutChangeEvent) =>
    setWidth(Math.max(0, event.nativeEvent.layout.width - THUMB));

  const thumbs = values.length > 1 ? [0, 1] : [0];
  const valueText = values.map(format).join(' – ');

  return (
    <View style={{ gap: spacing.sm }} testID={testID}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md }}>
        <Text style={[typography.bodyStrong, { color: colors.text, flexShrink: 1 }]}>{label}</Text>
        <Text
          accessibilityElementsHidden
          importantForAccessibility="no"
          style={[typography.bodyStrong, { color: colors.primary }]}
        >
          {valueText}
        </Text>
      </View>
      <GestureHandlerRootView>
        <GestureDetector gesture={pan}>
          <View onLayout={onLayout} style={{ height: minTouchTarget, justifyContent: 'center' }}>
            <View
              style={{
                position: 'absolute',
                start: THUMB / 2,
                end: THUMB / 2,
                height: 4,
                borderRadius: radius.full,
                backgroundColor: colors.line,
              }}
            />
            <Animated.View
              style={[
                {
                  position: 'absolute',
                  marginStart: THUMB / 2,
                  height: 4,
                  borderRadius: radius.full,
                  backgroundColor: colors.primary,
                },
                fillStyle,
              ]}
            />
            {thumbs.map((index) => {
              const value = values[index] ?? min;
              const name =
                thumbs.length > 1 && thumbLabels ? `${label}, ${thumbLabels[index]}` : label;
              return (
                <Animated.View
                  key={index}
                  accessible
                  accessibilityRole="adjustable"
                  accessibilityLabel={name}
                  accessibilityValue={{ min, max, now: value, text: format(value) }}
                  accessibilityActions={[
                    { name: 'increment', label: increaseLabel },
                    { name: 'decrement', label: decreaseLabel },
                    { name: 'plus', label: increaseLabel },
                    { name: 'minus', label: decreaseLabel },
                  ]}
                  onAccessibilityAction={(event) => {
                    const up =
                      event.nativeEvent.actionName === 'increment' ||
                      event.nativeEvent.actionName === 'plus';
                    onChange(stepThumb(values, index, up ? 1 : -1, bounds));
                  }}
                  style={[
                    {
                      position: 'absolute',
                      start: THUMB / 2 - minTouchTarget / 2,
                      width: minTouchTarget,
                      height: minTouchTarget,
                      alignItems: 'center',
                      justifyContent: 'center',
                    },
                    index === 0 ? lowStyle : highStyle,
                  ]}
                >
                  <View
                    style={{
                      width: THUMB,
                      height: THUMB,
                      borderRadius: radius.full,
                      backgroundColor: colors.surface,
                      borderWidth: 3,
                      borderColor: colors.primary,
                    }}
                  />
                </Animated.View>
              );
            })}
          </View>
        </GestureDetector>
      </GestureHandlerRootView>
    </View>
  );
}
