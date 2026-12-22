import Feather from '@expo/vector-icons/Feather';
import { BlurView } from 'expo-blur';
import { useEffect } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/ui';
import { dur, ease, useReduceMotion } from '@/lib/motion';
import { useTheme } from '@/lib/theme';

import { getHomeStrings } from './strings';

// Logo and location in one colour. The bar draws this twice (white over the hero, the text colour of
// the theme over the glass) and cross-fades the two, because an icon colour cannot be animated.
function BarLabels({ color, city }: Readonly<{ color: string; city?: string }>) {
  const strings = getHomeStrings();
  const { typography, home } = useTheme();

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: home.topBar.gap }}>
      <Text numberOfLines={1} style={[typography.logo, { color, flexShrink: 1 }]}>
        {strings.logo}
      </Text>
      {city ? (
        <View
          accessible
          accessibilityLabel={`${strings.locationLabel} : ${city}`}
          style={{
            marginStart: 'auto',
            flexDirection: 'row',
            alignItems: 'center',
            gap: home.topBar.locationGap,
          }}
        >
          <Feather name="map-pin" size={home.topBar.iconSize} color={color} />
          <Text numberOfLines={1} style={[typography.bodyStrong, { color }]}>
            {city}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

// Top bar of the home screen: logo, location (only when a real position is known: `city`) and the user's avatar. It floats over the hero in
// white and turns into glass (the surface colour of the theme, blurred, with a hairline) once the hero has scrolled away.
export function HomeTopBar({
  solid,
  city,
  userName,
}: Readonly<{ solid: boolean; city?: string; userName: string }>) {
  const { colors, spacing, home, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReduceMotion();
  const progress = useSharedValue(0);

  useEffect(() => {
    const target = solid ? 1 : 0;
    progress.set(reduceMotion ? target : withTiming(target, { duration: dur.fast, easing: ease }));
  }, [solid, reduceMotion, progress]);

  const glassStyle = useAnimatedStyle(() => ({ opacity: progress.get() }));
  const overHeroStyle = useAnimatedStyle(() => ({ opacity: 1 - progress.get() }));
  const overGlassStyle = useAnimatedStyle(() => ({ opacity: progress.get() }));

  // Android has no blur here: the glass colour is nearly opaque, so the bar stays readable.
  const blurs = Platform.OS !== 'android';
  const { topBar } = home;

  return (
    <View
      pointerEvents="none"
      style={{ position: 'absolute', top: 0, start: 0, end: 0, zIndex: 20 }}
    >
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
          glassStyle,
        ]}
      >
        {blurs ? (
          <BlurView
            intensity={topBar.blurIntensity}
            tint={isDark ? 'dark' : 'light'}
            style={StyleSheet.absoluteFill}
          />
        ) : null}
        <View
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: colors.surface, opacity: topBar.glassOpacity },
          ]}
        />
      </Animated.View>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: topBar.gap,
          minHeight: topBar.rowHeight,
          marginTop: insets.top + topBar.paddingVertical,
          marginBottom: topBar.paddingVertical,
          paddingHorizontal: spacing.page,
        }}
      >
        <View style={{ flex: 1 }}>
          <Animated.View style={overHeroStyle}>
            <BarLabels color={home.onDark} city={city} />
          </Animated.View>
          <Animated.View
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={[StyleSheet.absoluteFill, overGlassStyle]}
          >
            <BarLabels color={colors.text} city={city} />
          </Animated.View>
        </View>
        <Avatar name={userName} size="md" />
      </View>
    </View>
  );
}
