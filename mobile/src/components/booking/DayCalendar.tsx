import { Pressable, Text, View } from 'react-native';

import type { AppLocale } from '@/lib/locale';
import { minTouchTarget, useTheme } from '@/lib/theme';

import { FieldError } from './FieldError';
import { calendarWeeks, isSelectableDay, todayInTunis } from './form';
import { monthName, spokenDay, weekdayName } from './strings';

// The days that can be booked, one row per week (Monday first; the row mirrors in Arabic). Today is
// circled, the chosen day is filled, and the other days are greyed and struck through.
export function DayCalendar({
  label,
  value,
  locale,
  error,
  onChange,
}: Readonly<{
  label: string;
  value: string | null;
  locale: AppLocale;
  error?: string;
  onChange: (day: string) => void;
}>) {
  const { colors, typography, spacing, radius, textField } = useTheme();
  const now = new Date();
  const today = todayInTunis(now);
  const weeks = calendarWeeks(now);
  const open = weeks.flat().filter((day) => isSelectableDay(day, now));
  const months = [...new Set(open.map((day) => monthName(day, locale)))].join(' – ');

  return (
    <View style={{ gap: textField.labelGap }}>
      <Text
        style={[typography.bodyStrong, { fontSize: textField.labelFontSize, color: colors.text }]}
      >
        {label}
      </Text>
      <Text style={[typography.small, { color: colors.textMuted }]}>{months}</Text>
      {/* Hidden from screen readers: each day says its weekday itself. */}
      <View
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
        style={{ flexDirection: 'row' }}
      >
        {weeks[0].map((day) => (
          <Text
            key={day}
            numberOfLines={1}
            style={[typography.small, { flex: 1, textAlign: 'center', color: colors.textMuted }]}
          >
            {weekdayName(day, locale)}
          </Text>
        ))}
      </View>
      {weeks.map((week) => (
        <View key={week[0]} style={{ flexDirection: 'row', gap: spacing.xs / 2 }}>
          {week.map((day) => {
            const enabled = isSelectableDay(day, now);
            const selected = value === day;
            const idleColor = enabled ? colors.text : colors.textMuted;
            return (
              <Pressable
                key={day}
                testID={`day-${day}`}
                accessibilityRole="button"
                accessibilityLabel={spokenDay(day, locale)}
                accessibilityState={{ selected, disabled: !enabled }}
                disabled={!enabled}
                onPress={() => onChange(day)}
                style={{
                  flex: 1,
                  minHeight: minTouchTarget,
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: radius.full,
                  borderWidth: textField.borderWidth,
                  borderColor: day === today ? colors.primary : 'transparent',
                  backgroundColor: selected ? colors.primary : 'transparent',
                  opacity: enabled ? 1 : 0.5,
                }}
              >
                <Text
                  style={[
                    typography.bodyStrong,
                    {
                      color: selected ? colors.onPrimary : idleColor,
                      textDecorationLine: enabled ? 'none' : 'line-through',
                    },
                  ]}
                >
                  {Number(day.slice(8))}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ))}
      <FieldError message={error} />
    </View>
  );
}
