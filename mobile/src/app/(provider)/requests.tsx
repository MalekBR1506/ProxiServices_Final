import { ActivityIndicator, RefreshControl, SectionList, Text, View } from 'react-native';

import { RequestCard } from '@/components/bookings/RequestCard';
import { useProviderBookings } from '@/components/bookings/useProviderBookings';
import { useTabBarClearance } from '@/components/navigation/FloatingTabBar';
import { EmptyState, ErrorState, LoadingState, Screen } from '@/components/ui';
import {
  requestSections,
  REQUESTS_ACTIVE_TITLE,
  REQUESTS_EMPTY,
  REQUESTS_LOADING_LABEL,
  REQUESTS_NEW_EMPTY,
  REQUESTS_NEW_TITLE,
  REQUESTS_TITLE,
  type ProviderBooking,
} from '@/lib/provider-bookings';
import { useTheme } from '@/lib/theme';

type Section = { key: 'requests' | 'active'; title: string; data: ProviderBooking[] };

// "Demandes" tab of a provider (docs/design/screens/15-provider-requests.png): the new requests to
// answer and the jobs under way, from GET /api/bookings.
export default function RequestsScreen() {
  const { colors, typography, spacing } = useTheme();
  const clearance = useTabBarClearance();
  const bookings = useProviderBookings();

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
    <View style={{ paddingBottom: spacing.md }}>
      <Text accessibilityRole="header" style={[typography.title, { color: colors.text }]}>
        {REQUESTS_TITLE}
      </Text>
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
        renderItem={({ item }) => <RequestCard booking={item} />}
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
    </Screen>
  );
}
