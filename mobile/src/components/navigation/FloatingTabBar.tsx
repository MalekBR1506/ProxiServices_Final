import { BlurView } from 'expo-blur';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { dur, ease, spring, useReduceMotion } from '@/lib/motion';
import { tabBarBottom, tabBarClearance } from '@/lib/tab-bar';
import { useTheme } from '@/lib/theme';

import { useReportTabBarHeight, useTabBarHeight, useTabBarHidden } from './tab-bar-scroll';

// The floating pill of the Atelier design (docs/design/screens/02-home.png): the active tab is a
// pill with icon + label, the others are icon only. Its colours come from theme.tabBar.light / .dark.

type TabItemProps = {
  focused: boolean;
  label: string;
  // The number on the icon (unread notifications), or undefined.
  badge?: string | number;
  accessibilityLabel: string;
  testID?: string;
  renderIcon: (color: string) => ReactNode;
  onPress: () => void;
  onLongPress: () => void;
};

function TabItem({
  focused,
  label,
  badge,
  accessibilityLabel,
  testID,
  renderIcon,
  onPress,
  onLongPress,
}: TabItemProps) {
  const { typography, tabBar, tabBarColors } = useTheme();
  const reduceMotion = useReduceMotion();
  const [labelWidth, setLabelWidth] = useState(0);
  const progress = useSharedValue(focused ? 1 : 0);

  useEffect(() => {
    const target = focused ? 1 : 0;
    progress.set(reduceMotion ? target : withSpring(target, spring));
  }, [focused, reduceMotion, progress]);

  const activeWidth = Math.max(
    tabBar.itemMinWidth,
    tabBar.itemPadding * 2 + tabBar.iconSize + tabBar.itemGap + labelWidth,
  );

  const itemStyle = useAnimatedStyle(() => ({
    width: tabBar.itemMinWidth + progress.value * (activeWidth - tabBar.itemMinWidth),
  }));
  const pillStyle = useAnimatedStyle(() => ({ opacity: progress.value }));
  const activeStyle = useAnimatedStyle(() => ({ opacity: progress.value }));
  const inactiveStyle = useAnimatedStyle(() => ({ opacity: 1 - progress.value }));

  const labelStyle = [
    typography.bodyStrong,
    { fontSize: tabBar.labelFontSize, color: tabBarColors.activeContent },
  ];

  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected: focused }}
      testID={testID}
      onPress={onPress}
      onLongPress={onLongPress}
    >
      <Animated.View
        style={[
          styles.item,
          {
            height: tabBar.itemHeight,
            borderRadius: tabBar.itemHeight / 2,
            paddingStart: tabBar.itemPadding,
          },
          itemStyle,
        ]}
      >
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            { borderRadius: tabBar.itemHeight / 2, backgroundColor: tabBarColors.activePill },
            pillStyle,
          ]}
        />
        <View style={{ width: tabBar.iconSize, height: tabBar.iconSize }}>
          <Animated.View style={[StyleSheet.absoluteFill, inactiveStyle]}>
            {renderIcon(tabBarColors.inactiveContent)}
          </Animated.View>
          <Animated.View style={[StyleSheet.absoluteFill, activeStyle]}>
            {renderIcon(tabBarColors.activeContent)}
          </Animated.View>
          {badge === undefined ? null : (
            <View
              pointerEvents="none"
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={[
                styles.badge,
                {
                  top: tabBar.badgeOffsetTop,
                  end: tabBar.badgeOffsetEnd,
                  minWidth: tabBar.badgeSize,
                  height: tabBar.badgeSize,
                  borderRadius: tabBar.badgeSize / 2,
                  // On the bar the badge has the colours of the active pill; on the active pill itself
                  // they are swapped, so it is always visible.
                  backgroundColor: focused ? tabBarColors.activeContent : tabBarColors.activePill,
                },
              ]}
            >
              <Text
                numberOfLines={1}
                style={[
                  typography.tiny,
                  {
                    color: focused ? tabBarColors.activePill : tabBarColors.activeContent,
                    fontSize: tabBar.badgeFontSize,
                    lineHeight: tabBar.badgeSize,
                  },
                ]}
              >
                {badge}
              </Text>
            </View>
          )}
        </View>
        <Animated.Text
          numberOfLines={1}
          style={[labelStyle, { marginStart: tabBar.itemGap }, activeStyle]}
        >
          {label}
        </Animated.Text>
        {/* Invisible copy that measures the label, to know how wide the active pill must be. */}
        <View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={styles.measure}
        >
          <Text
            style={labelStyle}
            numberOfLines={1}
            onLayout={(event) => setLabelWidth(Math.ceil(event.nativeEvent.layout.width))}
          >
            {label}
          </Text>
        </View>
      </Animated.View>
    </Pressable>
  );
}

// Bottom padding a screen needs so its last content is not hidden behind the floating bar: the real
// height of the bar (measured by FloatingTabBar), where the bar sits, and a small gap. Before the bar is
// measured, and outside the tabs, the height the theme expects is used (lib/tab-bar.ts).
export function useTabBarClearance(): number {
  const { tabBar, spacing } = useTheme();
  const insets = useSafeAreaInsets();
  const measuredHeight = useTabBarHeight();
  return tabBarClearance({
    measuredHeight,
    insetBottom: insets.bottom,
    metrics: tabBar,
    gap: spacing.lg,
  });
}

export function FloatingTabBar({ state, descriptors, emitter, navigateToTab }: BottomTabBarProps) {
  const { radius, shadows, tabBar, tabBarColors } = useTheme();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReduceMotion();
  const reportHeight = useReportTabBarHeight();
  const sharedHidden = useTabBarHidden();
  const fallbackHidden = useSharedValue(0);
  const hidden = sharedHidden ?? fallbackHidden;

  // Always show the bar again when the user changes tab.
  useEffect(() => {
    hidden.set(0);
  }, [state.index, hidden]);

  const hideStyle = useAnimatedStyle(() => {
    const target = hidden.get();
    const duration = reduceMotion ? 0 : dur.base;
    return {
      opacity: withTiming(1 - target, { duration, easing: ease }),
      transform: [
        { translateY: withTiming(target * tabBar.hideOffset, { duration, easing: ease }) },
      ],
    };
  }, [reduceMotion]);

  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        styles.wrapper,
        { bottom: tabBarBottom(insets.bottom, tabBar.bottomOffset) },
        hideStyle,
      ]}
      // The real height of the bar, for useTabBarClearance (the screens keep that room free).
      onLayout={(event) => reportHeight?.(Math.ceil(event.nativeEvent.layout.height))}
    >
      <View
        style={[
          { borderRadius: tabBar.radius, backgroundColor: tabBarColors.background },
          shadows.tabBar,
        ]}
      >
        <View style={{ borderRadius: tabBar.radius, overflow: 'hidden' }}>
          {tabBarColors.blur ? (
            <BlurView
              intensity={tabBar.blurIntensity}
              tint="dark"
              style={StyleSheet.absoluteFill}
            />
          ) : null}
          <View
            accessibilityRole="tablist"
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              padding: tabBar.padding,
              gap: tabBar.gap,
              borderRadius: radius.full,
            }}
          >
            {state.routes.map((route, index) => {
              const { options } = descriptors[route.key];
              const focused = state.index === index;
              const label = options.title ?? route.name;

              const onPress = () => {
                const event = emitter.emit({
                  type: 'tabPress',
                  target: route.key,
                  canPreventDefault: true,
                });
                if (!focused && !event.defaultPrevented) {
                  navigateToTab(route.key);
                }
              };

              return (
                <TabItem
                  key={route.key}
                  focused={focused}
                  label={label}
                  badge={options.tabBarBadge}
                  accessibilityLabel={options.tabBarAccessibilityLabel ?? label}
                  testID={options.tabBarButtonTestID}
                  renderIcon={(color) =>
                    options.tabBarIcon?.({ focused, color, size: tabBar.iconSize })
                  }
                  onPress={onPress}
                  onLongPress={() => emitter.emit({ type: 'tabLongPress', target: route.key })}
                />
              );
            })}
          </View>
        </View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    start: 0,
    end: 0,
    alignItems: 'center',
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    overflow: 'hidden',
  },
  // The count on the icon: it sits on the top corner of the icon, inside the item (which clips).
  badge: {
    position: 'absolute',
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // A wide row, so the label keeps its natural width and can be measured.
  measure: {
    position: 'absolute',
    flexDirection: 'row',
    opacity: 0,
    width: 300,
  },
});
