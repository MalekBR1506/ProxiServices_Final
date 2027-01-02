import { useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';

import { StarRating } from '@/components/reviews/StarRating';
import { Button, Chip, LoadingState } from '@/components/ui';
import type { ProviderReview } from '@/lib/providers';
import { minTouchTarget, useTheme } from '@/lib/theme';

import {
  canSortReviews,
  REPLY_COLLAPSED_LINES,
  REVIEW_SORTS,
  replyHeading,
  reviewCardWidth,
  reviewSpoken,
  type ReviewSort,
} from './reviews';
import type { ProviderStrings } from './strings';
import { useRailNudge } from './useRailNudge';
import { useReviews } from './useReviews';

type ReviewListProps = Readonly<{ providerId: string; strings: ProviderStrings }>;

// The choice of the order, then the reviews in that order. Another order starts again from the first
// page. `count` is the number of reviews of the provider.
export function ReviewList({ providerId, strings, count }: ReviewListProps & { count: number }) {
  const { spacing } = useTheme();
  const [sort, setSort] = useState<ReviewSort>('recent');

  return (
    <View style={{ gap: spacing.md }}>
      {canSortReviews(count) ? (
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
      ) : null}
      <ReviewRail key={sort} providerId={providerId} sort={sort} strings={strings} />
    </View>
  );
}

// The reviews as a rail of quote cards (docs/design/screens/05-provider-scrolled.png, "Ce
// qu'en disent les voisins"): the comment in quotes, then the first name of the author and the date,
// and the stars. The rail bleeds to the screen edges, stops on each card, and loads the next page by
// itself when its end comes. The screen does not show it for a provider without any review (the rating
// summary says so).
function ReviewRail({ providerId, sort, strings }: ReviewListProps & { sort: ReviewSort }) {
  const { colors, typography, spacing, radius } = useTheme();
  const { width } = useWindowDimensions();
  const { reviews, loading, failed, hasMore, loadMore, retry } = useReviews(providerId, sort);
  const { ref, cancel } = useRailNudge<ProviderReview>(reviews.length > 1);
  const cardWidth = reviewCardWidth(width, spacing.page, spacing.md);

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

  const renderReview = ({ item: review }: { item: ProviderReview }) => {
    const date = strings.reviewDate(review.createdAt);
    return (
      <View
        accessible
        accessibilityLabel={reviewSpoken(review, strings)}
        style={{
          width: cardWidth,
          gap: spacing.md,
          padding: spacing.lg,
          borderRadius: radius.quote,
          backgroundColor: colors.surface,
          justifyContent: 'space-between',
        }}
      >
        <Text style={[typography.quote, { color: colors.text }]}>{`« ${review.comment} »`}</Text>
        <View style={{ gap: spacing.xs }}>
          <StarRating value={review.rating} compact />
          <Text style={[typography.small, { color: colors.textMuted }]}>
            {[review.authorName, date].filter(Boolean).join(' · ')}
          </Text>
        </View>
        {review.reply === null ? null : <ReviewReply review={review} strings={strings} />}
      </View>
    );
  };

  return (
    <View style={{ gap: spacing.md }}>
      <FlatList
        ref={ref}
        horizontal
        data={reviews}
        keyExtractor={(review) => review.id}
        renderItem={renderReview}
        showsHorizontalScrollIndicator={false}
        snapToInterval={cardWidth + spacing.md}
        decelerationRate="fast"
        onScrollBeginDrag={cancel}
        onEndReachedThreshold={0.5}
        onEndReached={hasMore && !loading && !failed ? loadMore : undefined}
        ListFooterComponent={
          hasMore && loading ? (
            <ActivityIndicator color={colors.primary} accessibilityLabel={strings.reviewsLoading} />
          ) : undefined
        }
        ListFooterComponentStyle={{ justifyContent: 'center' }}
        style={{ marginHorizontal: -spacing.page }}
        contentContainerStyle={{ paddingHorizontal: spacing.page, gap: spacing.md }}
      />
      {error}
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
