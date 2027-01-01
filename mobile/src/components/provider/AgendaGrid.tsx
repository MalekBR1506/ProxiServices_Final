import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';

import { textsWith } from '@/i18n/live';
import { dayLevel, monthCells, type DayLevel } from '@/lib/agenda';
import { dayLabel } from '@/lib/schedule';
import { minTouchTarget, radius, useTheme, withAlpha } from '@/lib/theme';

import { agendaKeys, agendaStrings, weekdayLetters } from './agenda';

// What a day is drawn with: the colour of its number of bookings, from the tokens of the theme
// (accent is the terracotta). A time off is the grey tone (surfaceAlt) and wins over the colour.
function useDayColors() {
  const { colors } = useTheme();
  const levels: Record<DayLevel, { background: string; text: string }> = {
    0: { background: 'transparent', text: colors.text },
    1: { background: colors.accentSoft, text: colors.onAccentSoft },
    2: { background: withAlpha(colors.accent, 0.55), text: colors.text },
    3: { background: colors.accent, text: colors.onAccent },
  };
  return { levels, timeOff: { background: colors.surfaceAlt, text: colors.textMuted } };
}

// The month: the weekday header (L M M J V S D) and the days in rows of 7, Monday first.
export function AgendaGrid({
  month,
  counts,
  timeOffDays,
  today,
  selected,
  onSelect,
}: Readonly<{
  month: string;
  counts: ReadonlyMap<string, number>;
  timeOffDays: ReadonlySet<string>;
  today: string;
  selected: string | null;
  onSelect: (day: string) => void;
}>) {
  const { colors, typography, spacing } = useTheme();
  const { t } = useTranslation();
  const palette = useDayColors();
  const cells = monthCells(month);
  const rows = Array.from({ length: cells.length / 7 }, (_, row) =>
    cells.slice(row * 7, row * 7 + 7),
  );

  return (
    <View style={{ gap: spacing.xs }} testID="agenda-grid">
      <View style={{ flexDirection: 'row' }} importantForAccessibility="no-hide-descendants">
        {weekdayLetters(t).map((letter, index) => (
          <Text
            key={index}
            style={[typography.small, { flex: 1, textAlign: 'center', color: colors.textMuted }]}
          >
            {letter}
          </Text>
        ))}
      </View>
      {rows.map((row, rowIndex) => (
        <View key={rowIndex} style={{ flexDirection: 'row', gap: spacing.xs }}>
          {row.map((day, cellIndex) => {
            if (day === null) return <View key={cellIndex} style={{ flex: 1 }} />;
            const count = counts.get(day) ?? 0;
            const timeOff = timeOffDays.has(day);
            const colorsOfDay = timeOff ? palette.timeOff : palette.levels[dayLevel(count)];
            const isToday = day === today;
            const isSelected = day === selected;
            return (
              <Pressable
                key={day}
                testID={`day-${day}`}
                accessibilityRole="button"
                accessibilityLabel={agendaStrings.cellLabel(dayLabel(day, t), count, timeOff, t)}
                accessibilityState={{ selected: isSelected }}
                onPress={() => onSelect(day)}
                style={{
                  flex: 1,
                  aspectRatio: 1,
                  minHeight: minTouchTarget - 4,
                  borderRadius: radius.thumbnail,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: colorsOfDay.background,
                  // The ring of today is the primary colour; the selected day has a thicker outline.
                  borderWidth: isSelected ? 3 : isToday ? 2 : 0,
                  borderColor: isSelected ? colors.text : colors.primary,
                }}
              >
                <Text style={[typography.bodyStrong, { color: colorsOfDay.text }]}>
                  {Number(day.slice(8))}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

// The legend under the grid: the four tones and what they mean.
export function AgendaLegend() {
  const { colors, typography, spacing } = useTheme();
  const { t } = useTranslation();
  const texts = textsWith(t, agendaKeys);
  const palette = useDayColors();
  const items = [
    { label: texts.legendLight, background: palette.levels[1].background },
    { label: texts.legendMedium, background: palette.levels[2].background },
    { label: texts.legendStrong, background: palette.levels[3].background },
    { label: texts.legendTimeOff, background: palette.timeOff.background },
  ];
  return (
    <View
      accessible
      accessibilityLabel={`${texts.legendTitle} : ${items.map((item) => item.label).join(', ')}`}
      style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }}
    >
      {items.map((item) => (
        <View
          key={item.label}
          style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}
        >
          <View
            style={{
              width: spacing.lg,
              height: spacing.lg,
              borderRadius: 5,
              backgroundColor: item.background,
              borderWidth: 1,
              borderColor: colors.line,
            }}
          />
          <Text style={[typography.small, { color: colors.textMuted }]}>{item.label}</Text>
        </View>
      ))}
    </View>
  );
}
