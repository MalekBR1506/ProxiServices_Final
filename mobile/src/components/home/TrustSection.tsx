import { useCallback, useEffect, useState } from 'react';
import { Text, useWindowDimensions, View, type TextStyle } from 'react-native';
import {
  useAnimatedReaction,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { ease, useReduceMotion } from '@/lib/motion';
import { useTheme } from '@/lib/theme';

import { formatCount } from './format';
import { PLACEHOLDER_TRUST_STATS } from './placeholders';
import { homeStrings } from './strings';

// A number that counts from 0 to `value` while `progress` goes from 0 to 1.
function CountUp({
  progress,
  value,
  decimals,
  style,
}: Readonly<{
  progress: SharedValue<number>;
  value: number;
  decimals: number;
  style: TextStyle;
}>) {
  const [text, setText] = useState(() => formatCount(0, decimals));
  const show = useCallback(
    (current: number) => setText(formatCount(current * value, decimals)),
    [value, decimals],
  );

  useAnimatedReaction(
    () => progress.get(),
    (current, previous) => {
      if (current !== previous) scheduleOnRN(show, current);
    },
  );

  return (
    <Text numberOfLines={1} style={style}>
      {text}
    </Text>
  );
}

type TrustSectionProps = Readonly<{
  // Scroll offset of the page: the numbers start counting when the section comes into view.
  scrollY: SharedValue<number>;
  // Room at the bottom for the floating tab bar.
  bottomInset: number;
}>;

// "Vérifiés un par un": deep olive section with three trust numbers that count up once
// (docs/design/screens/03-home-scrolled.png). It must be a direct child of the page ScrollView:
// its y position is read from the layout to know when it is on screen.
export function TrustSection({ scrollY, bottomInset }: TrustSectionProps) {
  const { colors, typography, spacing, statRow, home } = useTheme();
  const reduceMotion = useReduceMotion();
  const { height: windowHeight } = useWindowDimensions();
  const sectionY = useSharedValue(Number.POSITIVE_INFINITY);
  const progress = useSharedValue(0);
  const started = useSharedValue(false);
  const { trust } = home;

  useAnimatedReaction(
    () => scrollY.get() + windowHeight - sectionY.get() >= trust.revealOffset,
    (visible) => {
      if (!visible || started.get()) return;
      started.set(true);
      if (!reduceMotion) {
        progress.set(withTiming(1, { duration: trust.countUpDuration, easing: ease }));
      }
    },
  );

  // Reduce motion: show the final numbers, no counting.
  useEffect(() => {
    if (reduceMotion) progress.set(1);
  }, [reduceMotion, progress]);

  const numberStyle: TextStyle = {
    ...typography.number,
    fontSize: trust.numberSize,
    color: home.onDark,
    fontVariant: ['tabular-nums'],
  };
  const labelStyle: TextStyle = {
    ...typography.small,
    fontSize: statRow.labelFontSize,
    color: colors.onDarkMuted,
  };

  const stats = [
    {
      value: PLACEHOLDER_TRUST_STATS.verifiedCraftsmen,
      decimals: 0,
      label: homeStrings.trustVerified,
    },
    { value: PLACEHOLDER_TRUST_STATS.averageRating, decimals: 1, label: homeStrings.trustRating },
    {
      value: PLACEHOLDER_TRUST_STATS.responseMinutes,
      decimals: 0,
      label: homeStrings.trustResponse,
    },
  ] as const;

  return (
    <View
      onLayout={(event) => sectionY.set(event.nativeEvent.layout.y)}
      style={{
        marginTop: trust.marginTop,
        paddingTop: trust.paddingTop,
        paddingBottom: bottomInset,
        borderTopLeftRadius: trust.radius,
        borderTopRightRadius: trust.radius,
        backgroundColor: colors.primaryDeep,
      }}
    >
      <View style={{ paddingHorizontal: spacing.page }}>
        <Text accessibilityRole="header" style={[typography.title, { color: home.onDark }]}>
          {homeStrings.trustTitle}
        </Text>
        <Text style={[typography.body, { color: colors.onDarkMuted, marginTop: trust.leadGap }]}>
          {homeStrings.trustLead}
        </Text>
      </View>
      <View
        style={{
          flexDirection: 'row',
          marginHorizontal: spacing.page,
          marginTop: trust.statsMarginTop,
          paddingTop: trust.statsPaddingTop,
          borderTopWidth: statRow.dividerWidth,
          borderTopColor: trust.divider,
        }}
      >
        {stats.map((stat) => (
          <View
            key={stat.label}
            accessible
            accessibilityLabel={`${formatCount(stat.value, stat.decimals)} ${stat.label}`}
            style={{ flex: 1 }}
          >
            <CountUp
              progress={progress}
              value={stat.value}
              decimals={stat.decimals}
              style={numberStyle}
            />
            <Text numberOfLines={2} style={labelStyle}>
              {stat.label}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}
