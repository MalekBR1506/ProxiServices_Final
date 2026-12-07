import Feather from '@expo/vector-icons/Feather';
import { useEffect } from 'react';
import { AccessibilityInfo, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { OFFLINE_MESSAGE } from '@/lib/error-messages';
import { useIsOnline } from '@/lib/connectivity';
import { dur, ease, useReduceMotion } from '@/lib/motion';
import { toast, useTheme } from '@/lib/theme';

// A small banner under the status bar, above the content, while the phone is offline. It slides in
// when the connection drops and out when it is back. It is mounted once in the root layout.
// Fixed ink / cream tokens (the same as the toast): it reads the same in light and dark mode.

const HIDDEN_OFFSET = 80;

export function OfflineBanner() {
  const { typography, spacing } = useTheme();
  const insets = useSafeAreaInsets();
  const online = useIsOnline();
  const reduceMotion = useReduceMotion();
  const shown = useSharedValue(0);

  useEffect(() => {
    const config = { duration: reduceMotion ? 0 : dur.fast, easing: ease };
    shown.set(withTiming(online ? 0 : 1, config));
  }, [online, reduceMotion, shown]);

  // A screen reader hears it when the connection drops (the banner has no focus of its own).
  useEffect(() => {
    if (!online) AccessibilityInfo.announceForAccessibility(OFFLINE_MESSAGE);
  }, [online]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: shown.get(),
    transform: [{ translateY: (1 - shown.get()) * -HIDDEN_OFFSET }],
  }));

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        { position: 'absolute', start: 0, end: 0, top: insets.top, zIndex: 10 },
        animatedStyle,
      ]}
    >
      <View
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        accessibilityElementsHidden={online}
        importantForAccessibility={online ? 'no-hide-descendants' : 'yes'}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: toast.gap,
          paddingVertical: spacing.sm,
          paddingHorizontal: spacing.page,
          backgroundColor: toast.background,
        }}
      >
        <Feather name="wifi-off" size={18} color={toast.text} />
        <Text style={[typography.bodyStrong, { color: toast.text, flexShrink: 1 }]}>
          {OFFLINE_MESSAGE}
        </Text>
      </View>
    </Animated.View>
  );
}
