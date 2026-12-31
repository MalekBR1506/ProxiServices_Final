import Feather from '@expo/vector-icons/Feather';
import { useEffect, type ReactNode } from 'react';
import { AccessibilityInfo, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useIsOnline } from '@/lib/connectivity';
import { offlineMessage } from '@/lib/error-messages';
import { dur, ease, useReduceMotion } from '@/lib/motion';
import { toast, useTheme } from '@/lib/theme';

// A banner under the status bar while the phone is offline. It takes its own space: the app is
// pushed down while the banner is there, so no button (the back arrow of a header, a tab) is ever
// covered. It grows when the connection drops and shrinks when it is back (instant with reduce
// motion). Mounted once in the root layout around the navigator: <OfflineBanner>{app}</OfflineBanner>.
// Fixed ink / cream tokens (the same as the toast): it reads the same in light and dark mode.
//
// How the pushing works: every screen already leaves the height of the status bar at its top
// (safe area). The banner is a block of status-bar height + its own row. The app below it is pulled
// up by the status-bar height, so that its own top space sits behind the banner, and the net shift
// is exactly the height of the row.

export function OfflineBanner({ children }: Readonly<{ children: ReactNode }>) {
  const { colors, typography, spacing } = useTheme();
  const insets = useSafeAreaInsets();
  // Renders again when the language changes (offlineMessage reads the current language).
  useTranslation();
  const online = useIsOnline();
  const reduceMotion = useReduceMotion();
  // 0 = hidden, 1 = fully shown.
  const shown = useSharedValue(0);
  const rowHeight = useSharedValue(0);

  useEffect(() => {
    const config = { duration: reduceMotion ? 0 : dur.fast, easing: ease };
    shown.set(withTiming(online ? 0 : 1, config));
  }, [online, reduceMotion, shown]);

  // A screen reader hears it when the connection drops (the banner has no focus of its own).
  useEffect(() => {
    if (!online) AccessibilityInfo.announceForAccessibility(offlineMessage());
  }, [online]);

  const topInset = insets.top;
  const bannerStyle = useAnimatedStyle(() => ({
    height: (topInset + rowHeight.get()) * shown.get(),
  }));
  const contentStyle = useAnimatedStyle(() => ({
    marginTop: -topInset * shown.get(),
  }));

  return (
    <View style={{ flex: 1 }}>
      <Animated.View
        style={[{ overflow: 'hidden', zIndex: 1, backgroundColor: colors.background }, bannerStyle]}
      >
        <View
          onLayout={(event) => rowHeight.set(event.nativeEvent.layout.height)}
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          accessibilityElementsHidden={online}
          importantForAccessibility={online ? 'no-hide-descendants' : 'yes'}
          style={{
            position: 'absolute',
            start: 0,
            end: 0,
            bottom: 0,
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
            {offlineMessage()}
          </Text>
        </View>
      </Animated.View>
      <Animated.View style={[{ flex: 1 }, contentStyle]}>{children}</Animated.View>
    </View>
  );
}
