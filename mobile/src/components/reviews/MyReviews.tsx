import Feather from '@expo/vector-icons/Feather';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { I18nManager, Pressable, Text, View } from 'react-native';

import { useProviderProfile } from '@/components/provider/useProviderProfile';
import { Button, EmptyState, ErrorState, LoadingState, Screen, useToast } from '@/components/ui';
import type { ProviderReview } from '@/lib/providers';
import type { ReplyAction } from '@/lib/review-reply';
import { minTouchTarget, useTheme } from '@/lib/theme';

import { MyReviewCard } from './MyReviewCard';
import { ReplySheet, type ReplyTarget } from './ReplySheet';
import { useMyReviews } from './useMyReviews';

// "Mes avis": the screen where a provider reads the reviews about them and answers them. The profile
// id comes first (GET /api/provider/profile), then the reviews of that profile.
export function MyReviews() {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors, typography, spacing, radius } = useTheme();
  const { state, retry } = useProviderProfile();

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/account'));

  return (
    <Screen contentStyle={{ gap: spacing.xl, paddingBottom: spacing.xxxl }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('reviewReply.back')}
          hitSlop={spacing.sm}
          onPress={goBack}
          style={{
            width: minTouchTarget,
            height: minTouchTarget,
            borderRadius: radius.full,
            alignItems: 'center',
            justifyContent: 'center',
            marginStart: -spacing.md,
          }}
        >
          <Feather
            name={I18nManager.isRTL ? 'chevron-right' : 'chevron-left'}
            size={24}
            color={colors.text}
          />
        </Pressable>
        <Text
          accessibilityRole="header"
          numberOfLines={2}
          style={[typography.title, { color: colors.text, flex: 1 }]}
        >
          {t('reviewReply.title')}
        </Text>
      </View>

      {state.status === 'loading' ? (
        <LoadingState variant="skeleton" rows={3} label={t('reviewReply.loading')} />
      ) : null}
      {state.status === 'error' ? <ErrorState message={state.message} onRetry={retry} /> : null}
      {state.status === 'ready' ? <ReviewsOf profileId={state.profile.id} /> : null}
    </Screen>
  );
}

function ReviewsOf({ profileId }: Readonly<{ profileId: string }>) {
  const { t } = useTranslation();
  const toast = useToast();
  const { spacing } = useTheme();
  const list = useMyReviews(profileId);
  const [target, setTarget] = useState<ReplyTarget | null>(null);

  const onSent = (review: ProviderReview, action: ReplyAction) => {
    list.replace(review);
    setTarget(null);
    toast.show(t(action === 'reply' ? 'reviewReply.sent' : 'reviewReply.saved'), 'success');
  };

  if (list.reviews.length === 0) {
    if (list.loading) {
      return <LoadingState variant="skeleton" rows={3} label={t('reviewReply.loading')} />;
    }
    if (list.failed) {
      return <ErrorState title={t('reviewReply.errorTitle')} onRetry={list.retry} />;
    }
    return (
      <EmptyState
        icon="star"
        title={t('reviewReply.emptyTitle')}
        message={t('reviewReply.emptyText')}
      />
    );
  }

  return (
    <View style={{ gap: spacing.md }}>
      {list.reviews.map((review) => (
        <MyReviewCard
          key={review.id}
          review={review}
          onReply={(picked, action) => setTarget({ review: picked, action })}
        />
      ))}
      {list.failed ? (
        <ErrorState compact onRetry={list.retry} />
      ) : list.hasMore ? (
        <Button
          label={t('reviewReply.more')}
          variant="ghost"
          size="sm"
          loading={list.loading}
          onPress={list.loadMore}
        />
      ) : null}
      <ReplySheet target={target} onClose={() => setTarget(null)} onSent={onSent} />
    </View>
  );
}
