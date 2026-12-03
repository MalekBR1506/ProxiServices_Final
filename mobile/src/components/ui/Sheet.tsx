import { BlurView } from 'expo-blur';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Modal,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import Animated, {
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { dur, ease, useReduceMotion } from '@/lib/motion';
import { useTheme } from '@/lib/theme';

export type SheetProps = Readonly<{
  visible: boolean;
  // Called when the user closes the sheet (backdrop tap, drag down, Android back button, handle).
  onClose: () => void;
  title?: string;
  // Text of the close controls, for screen readers.
  closeLabel?: string;
  // No horizontal padding around the content (the content handles its own).
  flush?: boolean;
  children: ReactNode;
}>;

// Bottom sheet (docs/design/screens/06-booking-sheet.png): slides up smoothly (no bounce) over a dimmed,
// lightly blurred backdrop. It closes on a backdrop tap, a drag down on the handle / title, and the
// Android back button.
export function Sheet({
  visible,
  onClose,
  title,
  closeLabel = 'Fermer',
  flush = false,
  children,
}: SheetProps) {
  const { colors, typography, radius, spacing, sheet } = useTheme();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const reduceMotion = useReduceMotion();
  const [rendered, setRendered] = useState(visible);
  const translateY = useSharedValue(windowHeight);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Mount as soon as it is asked to open (adjusting state while rendering, not in an effect).
  if (visible && !rendered) setRendered(true);

  useEffect(() => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
    if (visible) {
      // Smooth slide up, no overshoot.
      translateY.set(reduceMotion ? 0 : withTiming(0, { duration: dur.sheetOpen, easing: ease }));
      return;
    }
    // Slide out, then unmount.
    const duration = reduceMotion ? 0 : dur.sheetClose;
    translateY.set(withTiming(windowHeight, { duration, easing: ease }));
    hideTimer.current = setTimeout(() => setRendered(false), duration);
    return () => {
      if (hideTimer.current) clearTimeout(hideTimer.current);
    };
  }, [visible, reduceMotion, windowHeight, translateY]);

  // A short drag that does not close the sheet: slide back up, same easing as closing, no bounce.
  const settle = useCallback(() => {
    translateY.set(reduceMotion ? 0 : withTiming(0, { duration: dur.sheetClose, easing: ease }));
  }, [reduceMotion, translateY]);

  // Drag down on the handle / title area: follows the finger, closes past a distance or a flick.
  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_event, gesture) => Math.abs(gesture.dy) > 4,
        onPanResponderMove: (_event, gesture) => {
          translateY.set(Math.max(0, gesture.dy));
        },
        onPanResponderRelease: (_event, gesture) => {
          if (gesture.dy > sheet.closeDistance || gesture.vy > sheet.closeVelocity) {
            onClose();
          } else {
            settle();
          }
        },
        onPanResponderTerminate: settle,
      }),
    [onClose, settle, sheet.closeDistance, sheet.closeVelocity, translateY],
  );

  const sheetStyle = useAnimatedStyle(() => ({ transform: [{ translateY: translateY.get() }] }));
  const scrimStyle = useAnimatedStyle(() => ({
    opacity: interpolate(translateY.get(), [0, windowHeight], [1, 0], 'clamp'),
  }));

  if (!rendered) return null;

  return (
    <Modal
      transparent
      animationType="none"
      statusBarTranslucent
      visible
      onRequestClose={onClose}
      accessibilityViewIsModal
    >
      <View style={StyleSheet.absoluteFill}>
        <Animated.View style={[StyleSheet.absoluteFill, scrimStyle]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={closeLabel}
            onPress={onClose}
            style={[StyleSheet.absoluteFill, { backgroundColor: sheet.scrim }]}
          >
            <BlurView intensity={sheet.blurIntensity} tint="dark" style={StyleSheet.absoluteFill} />
          </Pressable>
        </Animated.View>

        <Animated.View
          accessibilityViewIsModal
          style={[
            {
              position: 'absolute',
              start: 0,
              end: 0,
              bottom: 0,
              maxHeight: windowHeight * sheet.maxHeightRatio,
              backgroundColor: colors.surface,
              borderTopLeftRadius: radius.sheetTop,
              borderTopRightRadius: radius.sheetTop,
              paddingTop: sheet.paddingTop,
              paddingBottom: Math.max(sheet.paddingBottom, insets.bottom),
            },
            sheetStyle,
          ]}
        >
          <View {...pan.panHandlers}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={closeLabel}
              onPress={onClose}
              style={{ alignItems: 'center', paddingBottom: sheet.handleGap }}
            >
              <View
                style={{
                  width: sheet.handleWidth,
                  height: sheet.handleHeight,
                  borderRadius: sheet.handleRadius,
                  backgroundColor: colors.line,
                }}
              />
            </Pressable>
            {title ? (
              <Text
                accessibilityRole="header"
                style={[
                  typography.title,
                  {
                    color: colors.text,
                    fontSize: typography.heading.fontSize,
                    lineHeight: typography.heading.lineHeight,
                    paddingHorizontal: spacing.page,
                    paddingBottom: spacing.md,
                  },
                ]}
              >
                {title}
              </Text>
            ) : null}
          </View>
          <View style={{ flexShrink: 1, paddingHorizontal: flush ? 0 : spacing.page }}>
            {children}
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}
