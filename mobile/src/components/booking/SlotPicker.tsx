import { Text, View } from 'react-native';

import { Chip } from '@/components/ui';
import { useTheme } from '@/lib/theme';

import { FieldError } from './FieldError';
import { sameTime, slotsFor, type Time } from './form';
import { formatTime } from './strings';

// The free times of the chosen day, one chip each.
export function SlotPicker({
  label,
  hint,
  day,
  value,
  error,
  onChange,
}: Readonly<{
  label: string;
  // Shown while no day is chosen.
  hint: string;
  day: string | null;
  value: Time | null;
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
          {slots.map((slot) => (
            <Chip
              key={formatTime(slot)}
              testID={`slot-${formatTime(slot)}`}
              label={formatTime(slot)}
              selected={sameTime(value, slot)}
              onPress={() => onChange(slot)}
            />
          ))}
        </View>
      ) : (
        <Text style={[typography.small, { color: colors.textMuted }]}>{hint}</Text>
      )}
      <FieldError message={error} />
    </View>
  );
}
