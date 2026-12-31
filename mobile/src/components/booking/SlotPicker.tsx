import { Pressable, Text, View } from 'react-native';

import { Chip } from '@/components/ui';
import { useTheme } from '@/lib/theme';

import { FieldError } from './FieldError';
import { isTaken, sameTime, slotsFor, type Time } from './form';
import { formatTime } from './strings';

// The times of the chosen day, one chip each. A booked one is greyed, struck through like a closed
// day of the calendar, and can not be chosen.
export function SlotPicker({
  label,
  hint,
  day,
  value,
  taken,
  takenLabel,
  error,
  onChange,
}: Readonly<{
  label: string;
  // Shown while no day is chosen.
  hint: string;
  day: string | null;
  value: Time | null;
  // The booked moments of the day (ISO), and what a screen reader says of them.
  taken: readonly string[];
  takenLabel: string;
  error?: string;
  onChange: (time: Time) => void;
}>) {
  const { colors, typography, spacing, textField } = useTheme();
  const slots = day ? slotsFor(day, new Date()) : [];

  return (
    <View style={{ gap: textField.labelGap }}>
      <Text
        style={[typography.bodyStrong, { fontSize: textField.labelFontSize, color: colors.text }]}
      >
        {label}
      </Text>
      {day ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {slots.map((slot) =>
            isTaken(day, slot, taken) ? (
              <TakenSlot
                key={formatTime(slot)}
                time={formatTime(slot)}
                accessibilityLabel={`${formatTime(slot)}, ${takenLabel}`}
              />
            ) : (
              <Chip
                key={formatTime(slot)}
                testID={`slot-${formatTime(slot)}`}
                label={formatTime(slot)}
                selected={sameTime(value, slot)}
                onPress={() => onChange(slot)}
              />
            ),
          )}
        </View>
      ) : (
        <Text style={[typography.small, { color: colors.textMuted }]}>{hint}</Text>
      )}
      <FieldError message={error} />
    </View>
  );
}

// The shape of a Chip, which has no disabled state.
function TakenSlot({
  time,
  accessibilityLabel,
}: Readonly<{ time: string; accessibilityLabel: string }>) {
  const { colors, typography, radius, chip } = useTheme();

  return (
    <Pressable
      testID={`slot-${time}`}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: true }}
      disabled
      style={{
        paddingVertical: chip.paddingVertical,
        justifyContent: 'center',
        alignSelf: 'flex-start',
        paddingHorizontal: chip.paddingHorizontal,
        borderRadius: radius.full,
        borderWidth: chip.borderWidth,
        borderColor: colors.line,
        opacity: 0.5,
      }}
    >
      <Text
        style={[
          typography.bodyStrong,
          { fontSize: chip.fontSize, color: colors.textMuted, textDecorationLine: 'line-through' },
        ]}
      >
        {time}
      </Text>
    </Pressable>
  );
}
