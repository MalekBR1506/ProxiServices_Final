import { BlurView } from 'expo-blur';
import { useEffect, useState, type ReactElement, type ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type RefreshControlProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTabBarClearance } from '@/components/navigation/FloatingTabBar';
import { useTabBarScroll } from '@/components/navigation/tab-bar-scroll';
import { pagePadding } from '@/lib/layout';
import { dur, ease, useReduceMotion } from '@/lib/motion';
import { useTheme, withAlpha } from '@/lib/theme';

export type ScreenProps = Readonly<{
  children: ReactNode;
  // Wrap the content in a ScrollView (default). Turn it off for screens with their own list.
  scroll?: boolean;
  // Photo or video at the top. The content then starts in a sand panel with 28 top corners that
  // overlaps the hero by 28. The hero goes under the status bar until you scroll past it.
  hero?: ReactNode;
  // Keep the content above the keyboard (default true).
  keyboardAvoiding?: boolean;
  // The screen is inside the floating tab bar: leave room at the bottom and hide the bar on scroll.
  tabBar?: boolean;
  // Side padding of the content (default: the 22 page padding). Use 0 for full-width content.
  padded?: boolean;
  // A <RefreshControl> for pull to refresh (only with `scroll`).
  refreshControl?: ReactElement<RefreshControlProps>;
  contentStyle?: StyleProp<ViewStyle>;
  testID?: string;
}>;

// Base of every screen: sand background, safe areas, keyboard avoiding, optional scrolling, the
// hero + content sheet pattern (docs/design/screens/04-provider.png) and a status-bar backdrop so
// scrolled content never runs under the clock.
export function Screen({
  children,
  scroll = true,
  hero,
  keyboardAvoiding = true,
  tabBar = false,
  padded = true,
  refreshControl,
  contentStyle,
  testID,
}: ScreenProps) {
  const { colors, radius, spacing, screen, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReduceMotion();
  const tabBarClearance = useTabBarClearance();
  const tabBarScroll = useTabBarScroll();
  const { width: windowWidth } = useWindowDimensions();

  const hasHero = hero !== undefined && hero !== null;
  const [heroHeight, setHeroHeight] = useState(0);
  // Without a hero the backdrop is always on. With one it appears once the hero has scrolled away.
  const [backdropOn, setBackdropOn] = useState(!hasHero);
  const backdrop = useSharedValue(hasHero ? 0 : 1);

  useEffect(() => {
    const target = backdropOn || !hasHero ? 1 : 0;
    backdrop.set(reduceMotion ? target : withTiming(target, { duration: dur.fast, easing: ease }));
  }, [backdropOn, hasHero, reduceMotion, backdrop]);

  // 1 while the page is pulled down past its top (pull to refresh on iOS). The status-bar band is hidden
  // then: the spinner sits in that area and would be covered by it.
  const pulled = useSharedValue(0);

  const backdropStyle = useAnimatedStyle(() => ({ opacity: backdrop.get() * (1 - pulled.get()) }));

  const handleScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (tabBar) tabBarScroll.onScroll(event);
    const y = event.nativeEvent.contentOffset.y;
    if (refreshControl) pulled.set(y < 0 ? 1 : 0);
    if (!hasHero) return;
    const passed = y > heroHeight - screen.heroOverlap - insets.top;
    if (passed !== backdropOn) setBackdropOn(passed);
  };

  const bottom = tabBar ? tabBarClearance : insets.bottom + spacing.xl;
  // Wider on a tablet: the content keeps a readable width in the middle.
  const side = padded ? pagePadding(windowWidth, spacing.page, screen.maxContentWidth) : 0;

  const content = (
    <View
      style={[
        hasHero
          ? {
              marginTop: -screen.heroOverlap,
              backgroundColor: colors.background,
              borderTopLeftRadius: radius.sheetTop,
              borderTopRightRadius: radius.sheetTop,
              paddingTop: screen.contentPaddingTop,
            }
          : { paddingTop: insets.top + spacing.xl },
        { paddingHorizontal: side, paddingBottom: bottom },
        contentStyle,
      ]}
    >
      {children}
    </View>
  );

  const heroBlock = hasHero ? (
    <View onLayout={(event) => setHeroHeight(event.nativeEvent.layout.height)}>{hero}</View>
  ) : null;

  const body = scroll ? (
    <ScrollView
      onScroll={handleScroll}
      scrollEventThrottle={tabBarScroll.scrollEventThrottle}
      keyboardShouldPersistTaps="handled"
      contentInsetAdjustmentBehavior="never"
      refreshControl={refreshControl}
      style={{ flex: 1 }}
    >
      {heroBlock}
      {content}
    </ScrollView>
  ) : (
    <View style={{ flex: 1 }}>
      {heroBlock}
      {content}
    </View>
  );

  // Sand band over the top safe-area inset, always above the scrolling content. Where the blur is
  // not available (Android) it is opaque, so the clock stays readable.
  const blurs = Platform.OS !== 'android';
  const statusBarBackdrop =
    insets.top > 0 ? (
      <Animated.View
        pointerEvents="none"
        style={[
          { position: 'absolute', top: 0, start: 0, end: 0, height: insets.top, zIndex: 10 },
          backdropStyle,
        ]}
      >
        {blurs ? (
          <BlurView
            intensity={screen.statusBarBlur}
            tint={isDark ? 'dark' : 'light'}
            style={StyleSheet.absoluteFill}
          />
        ) : null}
        <View
          style={[
            StyleSheet.absoluteFill,
            {
              backgroundColor: blurs
                ? withAlpha(colors.background, screen.statusBarOpacity)
                : colors.background,
            },
          ]}
        />
      </Animated.View>
    ) : null;

  return (
    <View testID={testID} style={{ flex: 1, backgroundColor: colors.background }}>
      {keyboardAvoiding ? (
        // "padding" on Android too: with edge-to-edge the window does not shrink for the keyboard, so
        // without it the last field and the submit button stay under the keyboard (as in ChatScreen).
        <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
          {body}
        </KeyboardAvoidingView>
      ) : (
        body
      )}
      {statusBarBackdrop}
    </View>
  );
}
