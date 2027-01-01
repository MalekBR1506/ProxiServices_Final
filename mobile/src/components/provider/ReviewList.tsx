import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { StarRating } from '@/components/reviews/StarRating';
import { Button, Chip, LoadingState } from '@/components/ui';
import type { ProviderReview } from '@/lib/providers';
import { minTouchTarget, useTheme } from '@/lib/theme';

import {
  REPLY_COLLAPSED_LINES,
  REVIEW_SORTS,
  replyHeading,
  reviewSpoken,
  type ReviewSort,
} from './reviews';
import type { ProviderStrings } from './strings';
import { useReviews } from './useReviews';

const CARD_WIDTH = 280;

type ReviewListProps = Readonly<{ providerId: string; strings: ProviderStrings }>;

// The choice of the order, then the reviews in that order. Another order starts again from the first
// page.
export function ReviewList({ providerId, strings }: ReviewListProps) {
  const { spacing } = useTheme();
  const [sort, setSort] = useState<ReviewSort>('recent');

  return (
    <View style={{ gap: spacing.md }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        {REVIEW_SORTS.map((value) => (
          <Chip
            key={value}
            label={strings.reviewSort(value)}
            selected={sort === value}
            onPress={() => setSort(value)}
          />
        ))}
      </View>
      <ReviewRail key={sort} providerId={providerId} sort={sort} strings={strings} />
    </View>
  );
}

// The reviews as a rail of quote cards (docs/design/screens/05-provider-scrolled.png, "Ce
// qu'en disent les voisins"): the comment in quotes, then the first name of the author and the date,
// and the stars. The rail bleeds to the screen edges, and "Voir plus" under it adds the next page at its
// end. The screen does not show it for a provider without any review (the rating summary says so).
function ReviewRail({ providerId, sort, strings }: ReviewListProps & { sort: ReviewSort }) {
  const { colors, typography, spacing, radius } = useTheme();
  const { reviews, loading, failed, hasMore, loadMore, retry } = useReviews(providerId, sort);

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
            accessibilityLabel={reviewSpoken(review, strings)}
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
            {review.reply === null ? null : <ReviewReply review={review} strings={strings} />}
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

// The reply of the provider under a review: a soft block with its title and date, the text cut after a few
// lines, and a tap to show all of a long one. The card is one element for a screen reader (it reads the
// reply too), so the block only shows and toggles.
function ReviewReply({
  review,
  strings,
}: Readonly<{ review: ProviderReview; strings: ProviderStrings }>) {
  const { colors, typography, spacing, radius } = useTheme();
  const [open, setOpen] = useState(false);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={open ? strings.replyReadLess : strings.replyReadMore}
      accessibilityState={{ expanded: open }}
      onPress={() => setOpen((value) => !value)}
      style={{
        minHeight: minTouchTarget,
        gap: spacing.xs,
        padding: spacing.md,
        borderRadius: radius.input,
        backgroundColor: colors.surfaceAlt,
      }}
    >
      <Text style={[typography.small, { color: colors.text }]}>
        {replyHeading(review, strings)}
      </Text>
      <Text
        numberOfLines={open ? undefined : REPLY_COLLAPSED_LINES}
        style={[typography.small, { color: colors.text }]}
      >
        {review.reply}
      </Text>
    </Pressable>
  );
}
