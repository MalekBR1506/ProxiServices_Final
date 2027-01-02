import Feather from '@expo/vector-icons/Feather';
import { useTranslation } from 'react-i18next';
import { I18nManager, Pressable, Text, View } from 'react-native';

import { ErrorState, LoadingState } from '@/components/ui';
import { textsWith } from '@/i18n/live';
import {
  defaultSelectedDay,
  isDayInTimeOff,
  monthCells,
  monthArrowIcon,
  monthLabel,
  shiftMonth,
} from '@/lib/agenda';
import { dayLabel, tunisDate, type TimeOff } from '@/lib/schedule';
import { minTouchTarget, radius, useTheme } from '@/lib/theme';

import { agendaKeys, agendaStrings, type Agenda } from './agenda';
import { AgendaDayList } from './AgendaDayList';
import { AgendaGrid, AgendaLegend } from './AgendaGrid';
import { RefreshNotice } from './RefreshNotice';
import type { RemoteHook } from './useRemote';
import type { AgendaHook } from './useAgenda';

// The "Agenda" section of the Calendrier tab: the month (one square per day, coloured by its number of
// bookings, grey for a day off), and the bookings of the selected day by hour. The data comes from the
// screen (GET /api/provider/agenda and GET /api/provider/time-off); every day and hour is read in Tunis
// time.
export function AgendaSection({
  month,
  onMonthChange,
  selected,
  onSelect,
  agenda,
  timeOffs,
}: Readonly<{
  month: string;
  onMonthChange: (month: string) => void;
  selected: string | null;
  onSelect: (day: string | null) => void;
  agenda: AgendaHook;
  timeOffs: RemoteHook<TimeOff[]>;
}>) {
  const { colors, typography, spacing } = useTheme();
  const { t } = useTranslation();
  const texts = textsWith(t, agendaKeys);
  const today = tunisDate(new Date());

  const goTo = (target: string) => {
    onMonthChange(target);
    onSelect(defaultSelectedDay(target, new Date()));
  };

  const offList = timeOffs.state.status === 'ready' ? timeOffs.state.data : [];
  const timeOffDays = new Set(
    monthCells(month).filter((day): day is string => day !== null && isDayInTimeOff(day, offList)),
  );
  const data: Agenda | null = agenda.state.status === 'ready' ? agenda.state.data : null;
  const days = data?.days ?? [];
  const counts = new Map(days.map((day) => [day.date, day.count]));
  const selectedDay = days.find((day) => day.date === selected);

  return (
    <View style={{ gap: spacing.lg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <MonthArrow
          icon={monthArrowIcon('previous', I18nManager.isRTL)}
          label={texts.previous}
          onPress={() => goTo(shiftMonth(month, -1))}
        />
        <Text
          accessibilityRole="header"
          accessibilityLiveRegion="polite"
          style={[typography.heading, { color: colors.text }]}
        >
          {monthLabel(month, t)}
        </Text>
        <MonthArrow
          icon={monthArrowIcon('next', I18nManager.isRTL)}
          label={texts.next}
          onPress={() => goTo(shiftMonth(month, 1))}
        />
      </View>

      <RefreshNotice message={agenda.notice} />
      {timeOffs.state.status === 'error' ? <RefreshNotice message={texts.timeOffsFailed} /> : null}

      {agenda.state.status === 'loading' ? (
        <LoadingState variant="skeleton" rows={4} label={texts.loading} />
      ) : null}
      {agenda.state.status === 'error' ? (
        <ErrorState
          title={texts.errorTitle}
          message={agenda.state.message}
          retryLabel={texts.retry}
          onRetry={agenda.retry}
        />
      ) : null}
      {data !== null ? (
        <>
          <AgendaGrid
            month={month}
            counts={counts}
            timeOffDays={timeOffDays}
            today={today}
            selected={selected}
            onSelect={onSelect}
          />
          <AgendaLegend />
          {selected !== null ? (
            <AgendaDayList
              title={agendaStrings.bookingsOf(dayLabel(selected, t), t)}
              bookings={selectedDay?.bookings ?? []}
              timeOff={timeOffDays.has(selected)}
            />
          ) : null}
        </>
      ) : null}
    </View>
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
