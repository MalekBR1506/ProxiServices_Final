import { useState } from 'react';
import { ActivityIndicator, RefreshControl, SectionList, Text, View } from 'react-native';

import { RequestCard } from '@/components/bookings/RequestCard';
import { JobPhotosSheet } from '@/components/job-photos/JobPhotosSheet';
import { useOpenReports } from '@/components/reports/useOpenReports';
import { useProviderBookings } from '@/components/bookings/useProviderBookings';
import { useTabBarClearance } from '@/components/navigation/FloatingTabBar';
import { EmptyState, ErrorState, LoadingState, Screen, StatRow, useToast } from '@/components/ui';
import {
  ACCEPT_SUCCESS,
  answerErrorMessage,
  bookingCounters,
  counterStats,
  DECLINE_SUCCESS,
  JOB_SUCCESS,
  jobErrorMessage,
  requestSections,
  REQUESTS_ACTIVE_TITLE,
  REQUESTS_EMPTY,
  REQUESTS_LOADING_LABEL,
  REQUESTS_NEW_EMPTY,
  REQUESTS_NEW_TITLE,
  REQUESTS_TITLE,
  type JobAction,
  type ProviderBooking,
  type RequestAnswer,
} from '@/lib/provider-bookings';
import { ApiError } from '@/lib/api';
import { useTheme } from '@/lib/theme';

type Section = { key: 'requests' | 'active'; title: string; data: ProviderBooking[] };

// "Demandes" tab of a provider (docs/design/screens/15-provider-requests.png): the new requests to
// answer and the jobs under way, from GET /api/bookings.
export default function RequestsScreen() {
  const { colors, typography, spacing } = useTheme();
  const clearance = useTabBarClearance();
  const bookings = useProviderBookings();
  const reported = useOpenReports();
  const toast = useToast();
  // The optional photo step after "Terminer" (components/job-photos/JobPhotosSheet.tsx).
  const [photosFor, setPhotosFor] = useState<string | null>(null);

  // Accepts or declines a request and tells the provider how it went. A request that already changed
  // (409) or is gone (404) is shown again as the server has it.
  const answerRequest = async (booking: ProviderBooking, choice: RequestAnswer) => {
    try {
      await bookings.answer(booking.id, choice);
      toast.show(choice === 'ACCEPTED' ? ACCEPT_SUCCESS : DECLINE_SUCCESS, 'success');
    } catch (error) {
      const code = error instanceof ApiError ? error.code : 'UNKNOWN';
      toast.show(answerErrorMessage(code), 'error');
      if (code === 'INVALID_TRANSITION' || code === 'NOT_FOUND') bookings.reload();
    }
  };

  // Starts or completes a job and tells the provider how it went. A job that already changed (409) or
  // is gone (404) is shown again as the server has it.
  const advanceJob = async (booking: ProviderBooking, action: JobAction) => {
    try {
      await bookings.advance(booking.id, action);
      toast.show(JOB_SUCCESS[action], 'success');
      if (action === 'COMPLETED') setPhotosFor(booking.id);
    } catch (error) {
      const code = error instanceof ApiError ? error.code : 'UNKNOWN';
      toast.show(jobErrorMessage(code), 'error');
      if (code === 'INVALID_TRANSITION' || code === 'NOT_FOUND') bookings.reload();
    }
  };

  const { requests, active } = requestSections(bookings.items);
  const empty = requests.length === 0 && active.length === 0;
  // The sections only exist once the data is there. A provider with no request still sees the
  // "Nouvelles demandes" title as long as there is a job under way.
  const sections: Section[] =
    bookings.status === 'ready' && !empty
      ? [
          { key: 'requests', title: REQUESTS_NEW_TITLE, data: requests },
          ...(active.length > 0
            ? [{ key: 'active' as const, title: REQUESTS_ACTIVE_TITLE, data: active }]
            : []),
        ]
      : [];

  const header = (
    <View style={{ gap: spacing.lg, paddingBottom: spacing.md }}>
      <Text accessibilityRole="header" style={[typography.title, { color: colors.text }]}>
        {REQUESTS_TITLE}
      </Text>
      {bookings.status === 'ready' ? (
        <StatRow testID="request-counters" stats={counterStats(bookingCounters(bookings.items))} />
      ) : null}
    </View>
  );

  let emptyView;
  if (bookings.status === 'loading') {
    emptyView = <LoadingState variant="skeleton" rows={3} label={REQUESTS_LOADING_LABEL} />;
  } else if (bookings.status === 'error') {
    emptyView = <ErrorState code={bookings.errorCode} onRetry={bookings.retry} />;
  } else if (bookings.loadingMore) {
    // The other pages are still coming.
    emptyView = <LoadingState label={REQUESTS_LOADING_LABEL} />;
  } else {
    emptyView = (
      <EmptyState icon="inbox" title={REQUESTS_EMPTY.title} message={REQUESTS_EMPTY.text} />
    );
  }

  const footer = (
    <View style={{ gap: spacing.md, paddingTop: spacing.sm }}>
      {bookings.failed === 'more' || bookings.failed === 'refresh' ? (
        <ErrorState compact code={bookings.errorCode} onRetry={bookings.retry} />
      ) : null}
      {bookings.loadingMore && sections.length > 0 ? (
        <View accessibilityLabel={REQUESTS_LOADING_LABEL}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : null}
    </View>
  );

  return (
    <Screen scroll={false} tabBar={false} contentStyle={{ flex: 1, paddingBottom: 0 }}>
      <SectionList
        sections={sections}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <RequestCard
            booking={item}
            onAnswer={answerRequest}
            onAdvance={advanceJob}
            reported={reported.has(item.id)}
          />
        )}
        renderSectionHeader={({ section }) => (
          <Text
            accessibilityRole="header"
            style={[
              typography.heading,
              { color: colors.text, paddingTop: spacing.md, paddingBottom: spacing.md },
            ]}
          >
            {section.title}
          </Text>
        )}
        renderSectionFooter={({ section }) =>
          section.key === 'requests' && section.data.length === 0 ? (
            <Text style={[typography.body, { color: colors.textMuted, paddingBottom: spacing.md }]}>
              {REQUESTS_NEW_EMPTY}
            </Text>
          ) : null
        }
        stickySectionHeadersEnabled={false}
        ListHeaderComponent={header}
        ListEmptyComponent={emptyView}
        ListFooterComponent={footer}
        alwaysBounceVertical
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={bookings.refreshing}
            onRefresh={bookings.refresh}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
        contentContainerStyle={{ paddingBottom: clearance }}
      />
      <JobPhotosSheet bookingId={photosFor} onClose={() => setPhotosFor(null)} />
    </Screen>
  );
}
