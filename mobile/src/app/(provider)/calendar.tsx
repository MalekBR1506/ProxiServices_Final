import { useRouter } from 'expo-router';
import { useState } from 'react';
import { RefreshControl, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { agendaStrings } from '@/components/provider/agenda';
import { AgendaSection } from '@/components/provider/AgendaSection';
import { AvailabilitySection } from '@/components/provider/AvailabilitySection';
import {
  calendarStrings,
  fetchAvailability,
  fetchTimeOffs,
  loadErrorMessage,
} from '@/components/provider/calendar';
import {
  CALENDAR_SECTIONS,
  calendarTabTexts,
  type CalendarSection,
} from '@/components/provider/calendar-tab';
import { dayMapTexts } from '@/components/provider/day-map';
import { TimeOffSection } from '@/components/provider/TimeOffSection';
import { useAgenda } from '@/components/provider/useAgenda';
import { useRemote } from '@/components/provider/useRemote';
import { Button, Screen, SegmentedControl } from '@/components/ui';
import { currentMonth, defaultSelectedDay } from '@/lib/agenda';
import { useAppLocale } from '@/lib/locale';
import { useTheme } from '@/lib/theme';

// Calendrier tab of a provider, in two sections chosen with the switch under the title:
//  - Agenda: the month with the bookings of each day (GET /api/provider/agenda) and the days off;
//  - Disponibilités: the weekly hours (one switch and two times per weekday, one Save button) and the
//    days off (list, add, delete), /api/provider/availability and /api/provider/time-off.
// Both sections stay mounted (the hidden one is not drawn), so the month and the day chosen in the
// agenda are still there when the person comes back. The days off are loaded once for both: a day off
// added in Disponibilités shows in the agenda at once. Hours are in Tunis time. Pulling the screen down
// reloads everything quietly. "Voir ma journée sur la carte" opens today's jobs on a map (day-map, R24).
export default function CalendarScreen() {
  const router = useRouter();
  const { colors, typography, spacing } = useTheme();
  const locale = useAppLocale();
  const dayMap = dayMapTexts(locale);
  const insets = useSafeAreaInsets();
  const [section, setSection] = useState<CalendarSection>('agenda');
  const [month, setMonth] = useState(() => currentMonth(new Date()));
  const [selected, setSelected] = useState<string | null>(() =>
    defaultSelectedDay(currentMonth(new Date()), new Date()),
  );
  const agenda = useAgenda(month, agendaStrings.failed);
  const availability = useRemote(fetchAvailability, loadErrorMessage);
  const timeOffs = useRemote(fetchTimeOffs, loadErrorMessage, true);
  const tabTexts = calendarTabTexts();

  const refresh = async () => {
    await Promise.all([
      agenda.refresh(),
      availability.refresh(calendarStrings.hoursFailed),
      timeOffs.refresh(calendarStrings.offFailed),
    ]);
  };

  const options = CALENDAR_SECTIONS.map((value) => ({
    value,
    label: value === 'agenda' ? tabTexts.agenda : tabTexts.availability,
  }));

  return (
    <Screen
      tabBar
      contentStyle={{ gap: spacing.lg }}
      refreshControl={
        <RefreshControl
          refreshing={agenda.refreshing || availability.refreshing || timeOffs.refreshing}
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
      <Button
        label={dayMap.open}
        accessibilityHint={dayMap.openHint}
        variant="secondary"
        icon="map"
        onPress={() => router.push('/day-map')}
      />
      <SegmentedControl
        options={options}
        value={section}
        onChange={setSection}
        accessibilityLabel={tabTexts.switchLabel}
      />
      <View style={{ display: section === 'agenda' ? 'flex' : 'none' }}>
        <AgendaSection
          month={month}
          onMonthChange={setMonth}
          selected={selected}
          onSelect={setSelected}
          agenda={agenda}
          timeOffs={timeOffs}
        />
      </View>
      <View style={{ display: section === 'availability' ? 'flex' : 'none', gap: spacing.lg }}>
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
      </View>
    </Screen>
  );
}
