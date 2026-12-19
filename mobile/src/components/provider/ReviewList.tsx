import { ScrollView, Text, View } from 'react-native';

import { StarRating } from '@/components/reviews/StarRating';
import { Button, LoadingState } from '@/components/ui';
import { useTheme } from '@/lib/theme';

import type { ProviderStrings } from './strings';
import { useReviews } from './useReviews';

const CARD_WIDTH = 280;

// The reviews, newest first, as a rail of quote cards (docs/design/screens/05-provider-scrolled.png, "Ce
// qu'en disent les voisins"): the comment in quotes, then the first name of the author and the date,
// and the stars. The rail bleeds to the screen edges, and "Voir plus" under it adds the next page at its
// end. The screen does not show it for a provider without any review (the rating summary says so).
export function ReviewList({
  providerId,
  strings,
}: Readonly<{ providerId: string; strings: ProviderStrings }>) {
  const { colors, typography, spacing, radius } = useTheme();
  const { reviews, loading, failed, hasMore, loadMore, retry } = useReviews(providerId);

  const error = failed ? (
    <View accessibilityRole="alert" style={{ gap: spacing.sm }}>
      <Text style={[typography.small, { color: colors.error }]}>{strings.reviewsError}</Text>
      <Button label={strings.retry} variant="secondary" size="sm" onPress={retry} />
    </View>
  ) : null;

  if (reviews.length === 0) {
    if (loading) {
      return <LoadingState variant="skeleton" rows={1} label={strings.reviewsLoading} />;
    }
    return error;
  }

  const rail = (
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
              <StarRating value={review.rating} compact />
              <Text style={[typography.small, { color: colors.textMuted }]}>
                {[review.authorName, date].filter(Boolean).join(' · ')}
              </Text>
            </View>
          </View>
        );
      })}
    </ScrollView>
  );

  return (
    <View style={{ gap: spacing.md }}>
      {rail}
      {error ??
        (hasMore ? (
          <Button
            label={strings.moreReviews}
            variant="ghost"
            size="sm"
            loading={loading}
            onPress={loadMore}
          />
        ) : null)}
    </View>
  );
}
