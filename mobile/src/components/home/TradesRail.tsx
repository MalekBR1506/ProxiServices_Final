import { useEffect } from 'react';
import { ScrollView, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { Button, Card } from '@/components/ui';
import { dur, ease, useReduceMotion } from '@/lib/motion';
import type { AppLocale } from '@/lib/locale';
import { useTheme } from '@/lib/theme';

import { tradesStrings } from './strings';
import { TradeCard } from './TradeCard';
import { useCategories } from './useCategories';

// Grey card with the shape of a trade card, while the categories load. It pulses softly (not with
// reduce motion).
function TradeSkeleton() {
  const { colors, radius, home } = useTheme();
  const reduceMotion = useReduceMotion();
  const pulse = useSharedValue(1);

  useEffect(() => {
    pulse.set(
      reduceMotion
        ? 1
        : withRepeat(withTiming(0.5, { duration: dur.slow, easing: ease }), -1, true),
    );
  }, [reduceMotion, pulse]);

  const style = useAnimatedStyle(() => ({ opacity: pulse.get() }));

  return (
    <Animated.View
      style={[
        {
          width: home.trades.cardWidth,
          height: home.trades.cardHeight,
          borderRadius: radius.categoryCard,
          backgroundColor: colors.surfaceAlt,
        },
        style,
      ]}
    />
  );
}

// "Métiers" on the home screen (docs/design/screens/02-home.png): a horizontal snap list of tall
// photo cards from GET /api/categories. Tapping a card calls onSelect with the category slug.
export function TradesRail({
  locale,
  onSelect,
}: Readonly<{ locale: AppLocale; onSelect: (slug: string) => void }>) {
  const { colors, typography, spacing, home } = useTheme();
  const { trades } = home;
  const text = tradesStrings[locale];
  const { data, error, loading, refresh } = useCategories();

  const rail = {
    paddingHorizontal: spacing.page,
    gap: trades.gap,
  } as const;

  let body;
  if (data && data.length > 0) {
    body = (
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={trades.cardWidth + trades.gap}
        snapToAlignment="start"
        decelerationRate="fast"
        contentContainerStyle={rail}
      >
        {data.map((category, index) => (
          <TradeCard
            key={category.id}
            category={category}
            locale={locale}
            index={index}
            onPress={() => onSelect(category.slug)}
          />
        ))}
      </ScrollView>
    );
  } else if (data && !error && !loading) {
    // Loaded, but the list is empty.
    body = (
      <View style={{ paddingHorizontal: spacing.page }}>
        <Text style={[typography.body, { color: colors.textMuted }]}>{text.empty}</Text>
      </View>
    );
  } else if (error) {
    body = (
      <View style={{ paddingHorizontal: spacing.page }}>
        <Card style={{ gap: trades.errorGap }}>
          <Text accessibilityLiveRegion="polite" style={[typography.body, { color: colors.error }]}>
            {text.error}
          </Text>
          <Button variant="primary" size="sm" label={text.retry} onPress={refresh} />
        </Card>
      </View>
    );
  } else {
    body = (
      <View
        accessible
        accessibilityLabel={text.loading}
        accessibilityState={{ busy: true }}
        style={[{ flexDirection: 'row' }, rail]}
      >
        {Array.from({ length: trades.skeletonCount }, (_, index) => (
          <TradeSkeleton key={index} />
        ))}
      </View>
    );
  }

  return (
    <View style={{ paddingTop: trades.paddingTop }}>
      <Text
        accessibilityRole="header"
        style={[
          typography.heading,
          { color: colors.text, marginHorizontal: spacing.page, marginBottom: trades.headingGap },
        ]}
      >
        {text.title}
      </Text>
      {body}
    </View>
  );
}
