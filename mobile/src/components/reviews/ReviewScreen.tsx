import Feather from '@expo/vector-icons/Feather';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { AccessibilityInfo, I18nManager, Pressable, Text, TextInput, View } from 'react-native';

import { Button, EmptyState, ErrorState, LoadingState, Screen, useToast } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { bookingWhen, serviceTitle, type ClientBooking } from '@/lib/bookings';
import {
  COMMENT_MAX,
  RATINGS,
  REVIEW_STRINGS,
  reviewErrorMessage,
  reviewPath,
  starLabel,
  validateReview,
  type ReviewErrors,
} from '@/lib/review';
import { minTouchTarget, useTheme } from '@/lib/theme';
import { useApiGet } from '@/lib/useApi';

// Stars and a comment for a finished booking (POST /api/bookings/{id}/review).
export function ReviewScreen({ bookingId }: Readonly<{ bookingId: string }>) {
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

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/bookings'));

  const submit = async () => {
    const found = validateReview({ rating, comment });
    setErrors(found);
    const message = found.rating ?? found.comment;
    if (message) {
      AccessibilityInfo.announceForAccessibility(message);
      return;
    }
    setSending(true);
    try {
      await api.post(reviewPath(bookingId), { rating, comment: comment.trim() });
      toast.show(REVIEW_STRINGS.success, 'success');
      goBack();
    } catch (failure) {
      toast.show(
        reviewErrorMessage(failure instanceof ApiError ? failure.code : 'UNKNOWN'),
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
      error && !loading ? (
        <ErrorState onRetry={refresh} />
      ) : (
        <LoadingState label={REVIEW_STRINGS.loading} />
      );
  } else if (booking.review !== null || booking.status !== 'COMPLETED') {
    content = (
      <EmptyState
        icon="star"
        title={REVIEW_STRINGS.unavailableTitle}
        message={
          booking.review !== null ? REVIEW_STRINGS.alreadyReviewed : REVIEW_STRINGS.notCompleted
        }
        actionLabel={REVIEW_STRINGS.back}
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
          <Text style={[typography.bodyStrong, { color: colors.text }]}>
            {REVIEW_STRINGS.ratingLabel}
          </Text>
          <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: spacing.sm }}>
            {RATINGS.map((value) => (
              <Pressable
                key={value}
                accessibilityRole="radio"
                accessibilityLabel={starLabel(value)}
                accessibilityState={{ selected: rating === value, checked: rating === value }}
                onPress={() => setRating(value)}
                style={{
                  width: minTouchTarget,
                  height: minTouchTarget,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {/* A filled or an outlined star, so the choice is not shown by the colour alone. */}
                <MaterialIcons
                  name={value <= rating ? 'star' : 'star-border'}
                  size={spacing.xxl}
                  color={value <= rating ? colors.accent : colors.textMuted}
                />
              </Pressable>
            ))}
          </View>
          {errorLine(errors.rating)}
        </View>

        <View style={{ gap: spacing.sm }}>
          <Text style={[typography.bodyStrong, { color: colors.text }]}>
            {REVIEW_STRINGS.commentLabel}
          </Text>
          <TextInput
            multiline
            value={comment}
            onChangeText={setComment}
            maxLength={COMMENT_MAX}
            accessibilityLabel={REVIEW_STRINGS.commentLabel}
            placeholder={REVIEW_STRINGS.commentPlaceholder}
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
          label={REVIEW_STRINGS.submit}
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
          accessibilityLabel={REVIEW_STRINGS.back}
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
          {REVIEW_STRINGS.title}
        </Text>
        {content}
      </View>
    </Screen>
  );
}
