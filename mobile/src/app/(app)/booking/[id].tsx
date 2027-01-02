import Feather from '@expo/vector-icons/Feather';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, I18nManager, Pressable, Text, View } from 'react-native';

import { BookingActions } from '@/components/bookings/BookingActions';
import { useBookingDetail } from '@/components/bookings/useBookingDetail';
import { MessageButton } from '@/components/chat/MessageButton';
import { ReportButton } from '@/components/reports/ReportButton';
import {
  Avatar,
  Badge,
  Button,
  Card,
  ErrorState,
  LoadingState,
  Screen,
  useToast,
} from '@/components/ui';
import {
  BACK_LABEL,
  CALL_LABEL,
  callAccessibilityLabel,
  canShowClientPhone,
  DETAIL_LOADING_LABEL,
  DETAIL_TITLE,
  detailErrorMessage,
  HISTORY_TODO,
  historySteps,
  MAPS_LABEL,
  mapsUrl,
  OPEN_FAILED,
  PHONE_AFTER_ACCEPT,
  phoneLabel,
  SECTION_ADDRESS,
  SECTION_CLIENT,
  SECTION_DESCRIPTION,
  SECTION_HISTORY,
  SECTION_PRICE,
  SECTION_PROVIDER,
  SECTION_WHEN,
  telUrl,
  type BookingDetail,
} from '@/lib/booking-detail';
import {
  BOOK_AGAIN_LABEL,
  bookAgainHref,
  bookingWhen,
  priceRange,
  serviceTitle,
  STATUS_BADGES,
  STATUS_LABELS,
} from '@/lib/bookings';
import { canOpenChat } from '@/lib/chat';
import { ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import {
  ACCEPT_SUCCESS,
  answerErrorMessage,
  isOutdated,
  DECLINE_SUCCESS,
  JOB_SUCCESS,
  jobErrorMessage,
  type JobAction,
  type ProviderBooking,
  type RequestAnswer,
} from '@/lib/provider-bookings';
import { useOpenReports } from '@/components/reports/useOpenReports';
import { canReport } from '@/lib/reports';
import { minTouchTarget, useTheme } from '@/lib/theme';

// Detail of a booking, for the provider and for the client (route /booking/{id}): the other party with a
// button to call, the address with a button that opens the maps, the problem described, and the history
// of the statuses. A provider also has the buttons that move the booking on.
export default function BookingDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const { colors, typography, spacing, radius } = useTheme();
  const router = useRouter();
  const toast = useToast();
  const { user } = useAuth();
  const detail = useBookingDetail(id);
  const reported = useOpenReports();
  const isProvider = user?.role === 'PROVIDER';

  const goBack = () =>
    router.canGoBack() ? router.back() : router.replace(isProvider ? '/requests' : '/bookings');

  // A booking that is gone (an old notification for example): back to the list, with a word.
  const gone = detail.state.status === 'error' && detail.state.errorCode === 'NOT_FOUND';
  const { show } = toast;
  useEffect(() => {
    if (!gone) return;
    show(detailErrorMessage('NOT_FOUND'), 'error');
    router.replace(isProvider ? '/requests' : '/bookings');
  }, [gone, isProvider, router, show]);

  const open = async (url: string | null) => {
    if (url === null) return;
    try {
      await Linking.openURL(url);
    } catch {
      toast.show(OPEN_FAILED, 'error');
    }
  };

  // The moves of a provider: the same texts and the same rules as the list (a booking that already
  // changed, 409, or is gone, 404, is read again).
  const code = (error: unknown) => (error instanceof ApiError ? error.code : 'UNKNOWN');
  const answerBooking = async (booking: ProviderBooking, choice: RequestAnswer) => {
    try {
      await detail.answer(choice, booking.status);
      toast.show(choice === 'ACCEPTED' ? ACCEPT_SUCCESS : DECLINE_SUCCESS, 'success');
    } catch (error) {
      toast.show(answerErrorMessage(code(error)), 'error');
      if (isOutdated(code(error))) detail.reload();
    }
  };
  const advanceBooking = async (_booking: ProviderBooking, action: JobAction) => {
    try {
      await detail.advance(action);
      toast.show(JOB_SUCCESS[action], 'success');
    } catch (error) {
      toast.show(jobErrorMessage(code(error)), 'error');
      if (code(error) === 'INVALID_TRANSITION' || code(error) === 'NOT_FOUND') detail.reload();
    }
  };

  const section = (title: string, children: React.ReactNode) => (
    <View style={{ gap: spacing.sm }}>
      <Text accessibilityRole="header" style={[typography.heading, { color: colors.text }]}>
        {title}
      </Text>
      {children}
    </View>
  );

  const body = (booking: BookingDetail) => {
    // Each side sees the other one.
    const other = isProvider ? booking.client : booking.provider;
    const phoneHidden = isProvider && !canShowClientPhone(booking.status);
    const number = phoneHidden ? null : other.phone;
    const phone = telUrl(number);
    const price = priceRange(booking);
    const steps = historySteps(booking);
    const badge = STATUS_BADGES[booking.status];

    return (
      <View style={{ gap: spacing.xl }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <Avatar name={other.name} size="lg" />
          <View style={{ flex: 1, gap: spacing.xs }}>
            <Text style={[typography.title, { color: colors.text }]} numberOfLines={2}>
              {other.name}
            </Text>
            <Text style={[typography.body, { color: colors.textMuted }]} numberOfLines={2}>
              {serviceTitle(booking)}
            </Text>
          </View>
        </View>
        <View style={{ alignSelf: 'flex-start' }}>
          <Badge label={STATUS_LABELS[booking.status]} variant={badge.variant} icon={badge.icon} />
        </View>

        {isProvider ? (
          <BookingActions booking={booking} onAnswer={answerBooking} onAdvance={advanceBooking} />
        ) : null}

        {!isProvider && booking.status === 'EXPIRED' ? (
          <Text style={[typography.small, { color: colors.textMuted }]}>
            {t('bookingNotes.expired')}
          </Text>
        ) : null}
        {!isProvider && booking.status === 'EXPIRED' ? (
          <Button
            label={BOOK_AGAIN_LABEL}
            variant="primary"
            icon="search"
            onPress={() => router.navigate(bookAgainHref(booking))}
          />
        ) : null}
        {canOpenChat(booking) ? <MessageButton bookingId={booking.id} name={other.name} /> : null}

        {!isProvider && booking.status === 'EXPIRED' ? (
          <Button
            label={BOOK_AGAIN_LABEL}
            variant="primary"
            icon="search"
            onPress={() => router.navigate(bookAgainHref(booking))}
          />
        ) : null}

        <Card size="sm">
          <View style={{ gap: spacing.lg }}>
            {section(
              isProvider ? SECTION_CLIENT : SECTION_PROVIDER,
              <View style={{ gap: spacing.md }}>
                <Text style={[typography.body, { color: colors.text }]}>
                  {number !== null ? phoneLabel(number) : other.name}
                </Text>
                {phoneHidden && booking.status === 'PENDING' ? (
                  <Text style={[typography.small, { color: colors.textMuted }]}>
                    {PHONE_AFTER_ACCEPT}
                  </Text>
                ) : null}
                {phone !== null ? (
                  <Button
                    label={CALL_LABEL}
                    variant="secondary"
                    icon="phone"
                    accessibilityLabel={callAccessibilityLabel(other.name)}
                    onPress={() => void open(phone)}
                  />
                ) : null}
              </View>,
            )}
            {section(
              SECTION_ADDRESS,
              <View style={{ gap: spacing.md }}>
                <Text style={[typography.body, { color: colors.text }]}>{booking.address}</Text>
                <Button
                  label={MAPS_LABEL}
                  variant="secondary"
                  icon="map-pin"
                  accessibilityLabel={`${MAPS_LABEL} : ${booking.address}`}
                  onPress={() => void open(mapsUrl(booking.address))}
                />
              </View>,
            )}
            {section(
              SECTION_WHEN,
              <Text style={[typography.body, { color: colors.text }]}>
                {bookingWhen(booking.scheduledAt)}
              </Text>,
            )}
            {price
              ? section(
                  SECTION_PRICE,
                  <Text style={[typography.body, { color: colors.text }]}>{price}</Text>,
                )
              : null}
            {section(
              SECTION_DESCRIPTION,
              <Text style={[typography.body, { color: colors.text }]}>{booking.description}</Text>,
            )}
          </View>
        </Card>

        {section(
          SECTION_HISTORY,
          <View>
            {steps.map((step, index) => {
              const todo = step.state === 'todo';
              const when = step.at !== null ? bookingWhen(step.at) : HISTORY_TODO;
              return (
                <View
                  key={step.key}
                  accessible
                  accessibilityLabel={`${step.label}, ${when}`}
                  style={{ flexDirection: 'row', gap: spacing.md }}
                >
                  <View style={{ alignItems: 'center', width: spacing.lg }}>
                    <View
                      style={{
                        width: spacing.md,
                        height: spacing.md,
                        marginTop: spacing.xs,
                        borderRadius: radius.full,
                        borderWidth: 2,
                        borderColor: todo ? colors.line : colors.primary,
                        backgroundColor: step.state === 'done' ? colors.primary : colors.background,
                      }}
                    />
                    {index < steps.length - 1 ? (
                      <View
                        style={{ flex: 1, width: spacing.xs / 2, backgroundColor: colors.line }}
                      />
                    ) : null}
                  </View>
                  <View style={{ flex: 1, paddingBottom: spacing.lg }}>
                    <Text
                      style={[
                        step.state === 'current' ? typography.bodyStrong : typography.body,
                        { color: todo ? colors.textMuted : colors.text },
                      ]}
                    >
                      {step.label}
                    </Text>
                    <Text style={[typography.small, { color: colors.textMuted }]}>{when}</Text>
                  </View>
                </View>
              );
            })}
          </View>,
        )}

        {canReport(booking) ? (
          <ReportButton bookingId={booking.id} name={other.name} open={reported.has(booking.id)} />
        ) : null}
      </View>
    );
  };

  let content;
  if (detail.state.status === 'loading') {
    content = <LoadingState variant="skeleton" rows={3} label={DETAIL_LOADING_LABEL} />;
  } else if (detail.state.status === 'error') {
    content = (
      <ErrorState
        message={detailErrorMessage(detail.state.errorCode)}
        code={detail.state.errorCode}
        onRetry={gone ? undefined : detail.retry}
      />
    );
  } else {
    content = body(detail.state.booking);
  }

  return (
    <Screen contentStyle={{ gap: spacing.lg, paddingBottom: spacing.xxl }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={BACK_LABEL}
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
          style={[typography.heading, { color: colors.text, flex: 1 }]}
        >
          {DETAIL_TITLE}
        </Text>
      </View>
      {content}
    </Screen>
  );
}
