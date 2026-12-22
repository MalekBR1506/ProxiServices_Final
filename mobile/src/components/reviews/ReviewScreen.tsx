import Feather from '@expo/vector-icons/Feather';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, I18nManager, Pressable, Text, TextInput, View } from 'react-native';

import { StarRating } from '@/components/reviews/StarRating';
import { Button, EmptyState, ErrorState, LoadingState, Screen, useToast } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { bookingWhen, serviceTitle, type ClientBooking } from '@/lib/bookings';
import {
  COMMENT_MAX,
  reviewErrorMessage,
  reviewPath,
  reviewStrings,
  validateReview,
  type ReviewErrors,
} from '@/lib/review';
import { minTouchTarget, useTheme } from '@/lib/theme';
import { useApiGet } from '@/lib/useApi';

// Stars and a comment for a finished booking (POST /api/bookings/{id}/review).
export function ReviewScreen({ bookingId }: Readonly<{ bookingId: string }>) {
  const { t } = useTranslation();
  const { colors, typography, spacing, radius, textField } = useTheme();
  const router = useRouter();
  const toast = useToast();
  const { data, error, loading, refresh } = useApiGet<{ booking: ClientBooking }>(
    `/api/bookings/${encodeURIComponent(bookingId)}`,
  );
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [errors, setErrors] = useState<ReviewErrors>({});
  const [sending, setSending] = useState(false);
  const texts = reviewStrings(t);

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/bookings'));

  const submit = async () => {
    const found = validateReview({ rating, comment }, t);
    setErrors(found);
    const message = found.rating ?? found.comment;
    if (message) {
      AccessibilityInfo.announceForAccessibility(message);
      return;
    }
    setSending(true);
    try {
      await api.post(reviewPath(bookingId), { rating, comment: comment.trim() });
      toast.show(texts.success, 'success');
      goBack();
    } catch (failure) {
      toast.show(
        reviewErrorMessage(failure instanceof ApiError ? failure.code : 'UNKNOWN', t),
        'error',
      );
      setSending(false);
    }
  };

  const errorLine = (message: string | undefined) =>
    message ? (
      <View
        accessibilityRole="alert"
        style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}
      >
        <Feather name="alert-triangle" size={spacing.lg} color={colors.error} />
        <Text style={[typography.small, { color: colors.error, flexShrink: 1 }]}>{message}</Text>
      </View>
    ) : null;

  const booking = data?.booking;
  let content;
  if (!booking) {
    content =
      error && !loading ? <ErrorState onRetry={refresh} /> : <LoadingState label={texts.loading} />;
  } else if (booking.review !== null || booking.status !== 'COMPLETED') {
    content = (
      <EmptyState
        icon="star"
        title={texts.unavailableTitle}
        message={booking.review !== null ? texts.alreadyReviewed : texts.notCompleted}
        actionLabel={texts.back}
        onAction={goBack}
      />
    );
  } else {
    content = (
      <View style={{ gap: spacing.lg }}>
        <Text style={[typography.body, { color: colors.textMuted }]}>
          {`${booking.provider.name} · ${serviceTitle(booking)}\n${bookingWhen(booking.scheduledAt)}`}
        </Text>

        <View style={{ gap: spacing.sm }}>
          <Text style={[typography.bodyStrong, { color: colors.text }]}>{texts.ratingLabel}</Text>
          <StarRating
            value={rating}
            onChange={(value) => {
              setRating(value);
              setErrors((current) => ({ ...current, rating: undefined }));
            }}
          />
          {errorLine(errors.rating)}
        </View>

        <View style={{ gap: spacing.sm }}>
          <Text style={[typography.bodyStrong, { color: colors.text }]}>{texts.commentLabel}</Text>
          <TextInput
            multiline
            value={comment}
            onChangeText={(text) => {
              setComment(text);
              setErrors((current) => ({ ...current, comment: undefined }));
            }}
            maxLength={COMMENT_MAX}
            accessibilityLabel={texts.commentLabel}
            placeholder={texts.commentPlaceholder}
            placeholderTextColor={colors.textMuted}
            selectionColor={colors.primary}
            textAlignVertical="top"
            style={[
              typography.body,
              {
                minHeight: textField.height * 2,
                padding: textField.paddingHorizontal,
                borderRadius: radius.input,
                borderWidth: textField.borderWidth,
                borderColor: errors.comment ? colors.error : colors.line,
                backgroundColor: colors.surface,
                color: colors.text,
              },
            ]}
          />
          {errorLine(errors.comment)}
        </View>

        <Button
          label={texts.submit}
          variant="action"
          loading={sending}
          onPress={() => void submit()}
        />
      </View>
    );
  }

  return (
    <Screen>
      <View style={{ gap: spacing.lg }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={texts.back}
          onPress={goBack}
          style={{
            alignSelf: 'flex-start',
            minWidth: minTouchTarget,
            minHeight: minTouchTarget,
            justifyContent: 'center',
          }}
        >
          <Feather
            name={I18nManager.isRTL ? 'chevron-right' : 'chevron-left'}
            size={24}
            color={colors.text}
          />
        </Pressable>
        <Text accessibilityRole="header" style={[typography.title, { color: colors.text }]}>
          {texts.title}
        </Text>
        {content}
      </View>
    </Screen>
  );
}
