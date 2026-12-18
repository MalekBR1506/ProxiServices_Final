import Feather from '@expo/vector-icons/Feather';
import { useState } from 'react';
import { Pressable, RefreshControl, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { agendaStrings } from '@/components/provider/agenda';
import { AgendaDayList } from '@/components/provider/AgendaDayList';
import { AgendaGrid, AgendaLegend } from '@/components/provider/AgendaGrid';
import { calendarStrings, fetchTimeOffs, loadErrorMessage } from '@/components/provider/calendar';
import { RefreshNotice } from '@/components/provider/RefreshNotice';
import { useAgenda } from '@/components/provider/useAgenda';
import { useRemote } from '@/components/provider/useRemote';
import { ErrorState, LoadingState, Screen } from '@/components/ui';
import {
  currentMonth,
  defaultSelectedDay,
  isDayInTimeOff,
  monthCells,
  monthLabel,
  shiftMonth,
} from '@/lib/agenda';
import { dayLabel, tunisDate } from '@/lib/schedule';
import { minTouchTarget, radius, useTheme } from '@/lib/theme';

// Agenda tab of a provider: the month (one square per day, coloured by its number of bookings, grey
// for a day off), and the bookings of the selected day by hour. The data is GET /api/provider/agenda
// (one month per request) and GET /api/provider/time-off (docs/api-contract.md). Every day and hour is
// read in Tunis time. Pulling the screen down reloads both quietly.
export default function AgendaScreen() {
  const { colors, typography, spacing } = useTheme();
  const insets = useSafeAreaInsets();
  const [month, setMonth] = useState(() => currentMonth(new Date()));
  const [selected, setSelected] = useState<string | null>(() =>
    defaultSelectedDay(currentMonth(new Date()), new Date()),
  );
  const agenda = useAgenda(month, agendaStrings.failed);
  const timeOffs = useRemote(fetchTimeOffs, loadErrorMessage, true);

  const today = tunisDate(new Date());

  const goTo = (target: string) => {
    setMonth(target);
    setSelected(defaultSelectedDay(target, new Date()));
  };

  const refresh = async () => {
    await Promise.all([agenda.refresh(), timeOffs.refresh(calendarStrings.offFailed)]);
  };

  const offList = timeOffs.state.status === 'ready' ? timeOffs.state.data : [];
  const timeOffDays = new Set(
    monthCells(month).filter((day): day is string => day !== null && isDayInTimeOff(day, offList)),
  );
  const days = agenda.state.status === 'ready' ? agenda.state.data.days : [];
  const counts = new Map(days.map((day) => [day.date, day.count]));
  const selectedDay = days.find((day) => day.date === selected);

  return (
    <Screen
      tabBar
      contentStyle={{ gap: spacing.lg }}
      refreshControl={
        <RefreshControl
          refreshing={agenda.refreshing || timeOffs.refreshing}
          onRefresh={refresh}
          tintColor={colors.text}
          colors={[colors.primary]}
          progressBackgroundColor={colors.surface}
          progressViewOffset={insets.top}
        />
      }
    >
      <Text accessibilityRole="header" style={[typography.title, { color: colors.text }]}>
        {agendaStrings.title}
      </Text>

      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <MonthArrow
          icon="chevron-left"
          label={agendaStrings.previous}
          onPress={() => goTo(shiftMonth(month, -1))}
        />
        <Text
          accessibilityRole="header"
          accessibilityLiveRegion="polite"
          style={[typography.heading, { color: colors.text }]}
        >
          {monthLabel(month)}
        </Text>
        <MonthArrow
          icon="chevron-right"
          label={agendaStrings.next}
          onPress={() => goTo(shiftMonth(month, 1))}
        />
      </View>

      <RefreshNotice message={agenda.notice} />
      {timeOffs.state.status === 'error' ? (
        <RefreshNotice message={agendaStrings.timeOffsFailed} />
      ) : null}

      {agenda.state.status === 'loading' ? (
        <LoadingState variant="skeleton" rows={4} label={agendaStrings.loading} />
      ) : null}
      {agenda.state.status === 'error' ? (
        <ErrorState
          title={agendaStrings.errorTitle}
          message={agenda.state.message}
          retryLabel={agendaStrings.retry}
          onRetry={agenda.retry}
        />
      ) : null}
      {agenda.state.status === 'ready' ? (
        <>
          <AgendaGrid
            month={month}
            counts={counts}
            timeOffDays={timeOffDays}
            today={today}
            selected={selected}
            onSelect={setSelected}
          />
          <AgendaLegend />
          {selected !== null ? (
            <AgendaDayList
              title={agendaStrings.bookingsOf(dayLabel(selected))}
              bookings={selectedDay?.bookings ?? []}
              timeOff={timeOffDays.has(selected)}
            />
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}

function MonthArrow({
  icon,
  label,
  onPress,
}: Readonly<{ icon: 'chevron-left' | 'chevron-right'; label: string; onPress: () => void }>) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={{
        width: minTouchTarget,
        height: minTouchTarget,
        borderRadius: radius.full,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Feather name={icon} size={24} color={colors.text} />
    </Pressable>
  );
}
