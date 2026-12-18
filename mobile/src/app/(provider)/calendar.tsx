import { RefreshControl, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AvailabilitySection } from '@/components/provider/AvailabilitySection';
import {
  calendarStrings,
  fetchAvailability,
  fetchTimeOffs,
  loadErrorMessage,
} from '@/components/provider/calendar';
import { TimeOffSection } from '@/components/provider/TimeOffSection';
import { useRemote } from '@/components/provider/useRemote';
import { Screen } from '@/components/ui';
import { useTheme } from '@/lib/theme';

// Calendrier tab of a provider: the weekly hours (one switch and two times per weekday, one Save button)
// and the days off (list, add, delete). The routes are /api/provider/availability and
// /api/provider/time-off (docs/api-contract.md). Hours are in Tunis time. Pulling the screen down
// reloads both quietly. The agenda of the bookings is the Agenda tab, not this one.
export default function CalendarScreen() {
  const { colors, typography, spacing } = useTheme();
  const insets = useSafeAreaInsets();
  const availability = useRemote(fetchAvailability, loadErrorMessage);
  const timeOffs = useRemote(fetchTimeOffs, loadErrorMessage);

  const refresh = async () => {
    await Promise.all([
      availability.refresh(calendarStrings.hoursFailed),
      timeOffs.refresh(calendarStrings.offFailed),
    ]);
  };

  return (
    <Screen
      tabBar
      contentStyle={{ gap: spacing.lg }}
      refreshControl={
        <RefreshControl
          refreshing={availability.refreshing || timeOffs.refreshing}
          onRefresh={refresh}
          tintColor={colors.text}
          colors={[colors.primary]}
          progressBackgroundColor={colors.surface}
          progressViewOffset={insets.top}
        />
      }
    >
      <Text accessibilityRole="header" style={[typography.title, { color: colors.text }]}>
        {calendarStrings.title}
      </Text>
      <View style={{ gap: spacing.md }}>
        <Text accessibilityRole="header" style={[typography.bodyStrong, { color: colors.text }]}>
          {calendarStrings.hoursTitle}
        </Text>
        <AvailabilitySection availability={availability} />
      </View>
      <View style={{ gap: spacing.md }}>
        <Text accessibilityRole="header" style={[typography.bodyStrong, { color: colors.text }]}>
          {calendarStrings.offTitle}
        </Text>
        <TimeOffSection timeOffs={timeOffs} />
      </View>
    </Screen>
  );
}
