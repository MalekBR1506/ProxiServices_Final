import { Text, View } from 'react-native';

import type { PublicProvider } from '@/lib/providers';
import { useTheme } from '@/lib/theme';

import { ratingBars } from './ratings';
import type { ProviderStrings } from './strings';

// The star glyphs of a rating: the filled ones in the accent text colour, the rest in the line colour.
// Decorative: the label of the parent says "4 out of 5".
export function Stars({ rating, size = 15 }: Readonly<{ rating: number; size?: number }>) {
  const { colors } = useTheme();
  return (
    <Text
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ fontSize: size, letterSpacing: 1 }}
    >
      {[1, 2, 3, 4, 5].map((star) => (
        <Text key={star} style={{ color: star <= rating ? colors.accentText : colors.line }}>
          ★
        </Text>
      ))}
    </Text>
  );
}

// Rating summary: the average and the number of reviews, and one bar per star from 5 to 1. A provider
// without any review shows a message, never an average.
export function RatingSummary({
  provider,
  strings,
}: Readonly<{ provider: PublicProvider; strings: ProviderStrings }>) {
  const { colors, typography, spacing, radius } = useTheme();
  const bars = ratingBars(provider.ratingBreakdown);

  if (provider.ratingCount === 0 && bars.every((bar) => bar.count === 0)) {
    return (
      <View accessible style={{ gap: spacing.xs }}>
        <Text style={[typography.bodyStrong, { color: colors.text }]}>{strings.noReviews}</Text>
        <Text style={[typography.small, { color: colors.textMuted }]}>{strings.noReviewsHint}</Text>
      </View>
    );
  }

  const average = strings.rating(provider.ratingAvg);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xl }}>
      <View
        accessible
        accessibilityLabel={`${strings.ratingOutOf(average)}, ${provider.ratingCount} ${strings.statReviews(provider.ratingCount)}`}
        style={{ alignItems: 'center', gap: spacing.xs }}
      >
        <Text style={[typography.number, { color: colors.text }]}>{average}</Text>
        <Stars rating={Math.round(provider.ratingAvg)} />
        <Text style={[typography.small, { color: colors.textMuted }]}>
          {provider.ratingCount} {strings.statReviews(provider.ratingCount)}
        </Text>
      </View>
      <View style={{ flex: 1, gap: spacing.sm }}>
        {bars.map((bar) => (
          <View
            key={bar.stars}
            accessible
            accessibilityLabel={`${strings.starsLabel(bar.stars)}: ${bar.count}`}
            style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}
          >
            <Text style={[typography.small, { color: colors.textMuted, width: spacing.lg }]}>
              {bar.stars}
            </Text>
            <View
              style={{
                flex: 1,
                height: spacing.sm,
                borderRadius: radius.full,
                backgroundColor: colors.surfaceAlt,
                overflow: 'hidden',
              }}
            >
              <View
                style={{
                  width: `${Math.round(bar.fraction * 100)}%`,
                  height: spacing.sm,
                  backgroundColor: colors.primary,
                }}
              />
            </View>
            <Text
              style={[
                typography.small,
                { color: colors.textMuted, minWidth: spacing.lg, textAlign: 'center' },
              ]}
            >
              {bar.count}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}
