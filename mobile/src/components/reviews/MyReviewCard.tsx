import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { StarRating } from '@/components/reviews/StarRating';
import { Button, Card } from '@/components/ui';
import { formatDate } from '@/lib/format';
import type { ProviderReview } from '@/lib/providers';
import { replyAction, type ReplyAction } from '@/lib/review-reply';
import { useTheme } from '@/lib/theme';

// One review of the provider on "Mes avis": the stars, the client's first name and the date, the
// comment, then the reply (or the button to write it). The reply can be changed during the 24 hours
// after the first one: after that only the text is shown.
export function MyReviewCard({
  review,
  onReply,
}: Readonly<{
  review: ProviderReview;
  onReply: (review: ProviderReview, action: ReplyAction) => void;
}>) {
  const { t } = useTranslation();
  const { colors, typography, spacing, radius } = useTheme();
  const action = replyAction(review);
  const date = formatDate(review.createdAt, undefined, { year: true });

  return (
    <Card size="sm" testID={`my-review-${review.id}`}>
      <View style={{ gap: spacing.md }}>
        <View
          accessible
          accessibilityLabel={t('reviewReply.spoken', {
            name: review.authorName,
            rating: review.rating,
            date,
            comment: review.comment,
          })}
          style={{ gap: spacing.xs }}
        >
          <StarRating value={review.rating} compact />
          <Text style={[typography.small, { color: colors.textMuted }]}>
            {[review.authorName, date].filter(Boolean).join(' · ')}
          </Text>
          <Text style={[typography.body, { color: colors.text }]}>{review.comment}</Text>
        </View>

        {review.reply === null ? null : (
          <View
            style={{
              gap: spacing.xs,
              padding: spacing.md,
              borderRadius: radius.input,
              backgroundColor: colors.surfaceAlt,
            }}
          >
            <Text style={[typography.bodyStrong, { color: colors.text }]}>
              {[
                t('reviewReply.yourReply'),
                review.replyAt === null
                  ? ''
                  : formatDate(review.replyAt, undefined, { year: true }),
              ]
                .filter(Boolean)
                .join(' · ')}
            </Text>
            <Text style={[typography.small, { color: colors.text }]}>{review.reply}</Text>
          </View>
        )}

        {action === null ? null : (
          <Button
            label={action === 'reply' ? t('reviewReply.reply') : t('reviewReply.edit')}
            accessibilityLabel={t(
              action === 'reply' ? 'reviewReply.replyTo' : 'reviewReply.editFor',
              { name: review.authorName },
            )}
            variant={action === 'reply' ? 'primary' : 'secondary'}
            size="sm"
            icon={action === 'reply' ? 'message-circle' : 'edit-2'}
            onPress={() => onReply(review, action)}
            testID={`reply-${review.id}`}
          />
        )}
      </View>
    </Card>
  );
}
