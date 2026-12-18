import { ScrollView, Text, View } from 'react-native';

import type { ProviderReview } from '@/lib/providers';
import { useTheme } from '@/lib/theme';

import { Stars } from './RatingSummary';
import type { ProviderStrings } from './strings';

const CARD_WIDTH = 280;

// The latest reviews as a rail of quote cards (docs/design/screens/05-provider-scrolled.png, "Ce
// qu'en disent les voisins"): the comment in quotes, then the first name of the author and the date,
// and the stars. The rail bleeds to the screen edges. Nothing is shown when there is no review (the
// rating summary says so).
export function ReviewList({
  reviews,
  strings,
}: Readonly<{ reviews: readonly ProviderReview[]; strings: ProviderStrings }>) {
  const { colors, typography, spacing, radius } = useTheme();
  if (reviews.length === 0) return null;

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={{ marginHorizontal: -spacing.page }}
      contentContainerStyle={{ paddingHorizontal: spacing.page, gap: spacing.md }}
    >
      {reviews.map((review) => {
        const date = strings.reviewDate(review.createdAt);
        return (
          <View
            key={review.id}
            accessible
            accessibilityLabel={`${review.authorName}, ${strings.ratingOutOf(String(review.rating))}, ${date}. ${review.comment}`}
            style={{
              width: CARD_WIDTH,
              gap: spacing.md,
              padding: spacing.lg,
              borderRadius: radius.quote,
              backgroundColor: colors.surface,
              justifyContent: 'space-between',
            }}
          >
            <Text
              style={[typography.quote, { color: colors.text }]}
            >{`« ${review.comment} »`}</Text>
            <View style={{ gap: spacing.xs }}>
              <Stars rating={review.rating} />
              <Text style={[typography.small, { color: colors.textMuted }]}>
                {[review.authorName, date].filter(Boolean).join(' · ')}
              </Text>
            </View>
          </View>
        );
      })}
    </ScrollView>
  );
}
