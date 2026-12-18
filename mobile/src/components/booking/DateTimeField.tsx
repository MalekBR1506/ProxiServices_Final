import Feather from '@expo/vector-icons/Feather';
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';

import { Button } from '@/components/ui';
import { textField, useTheme } from '@/lib/theme';

import { FieldError } from './FieldError';

// A field that opens the date or time picker of the phone: a dialog on Android, a wheel under the
// field on iOS.
export function DateTimeField({
  label,
  mode,
  value,
  text,
  placeholder,
  doneLabel,
  error,
  onChange,
}: Readonly<{
  label: string;
  mode: 'date' | 'time';
  value: Date | null;
  // The chosen value as shown, "" while nothing is chosen.
  text: string;
  placeholder: string;
  doneLabel: string;
  error?: string;
  onChange: (value: Date) => void;
}>) {
  const { colors, typography, radius } = useTheme();
  const [open, setOpen] = useState(false);

  // Nothing before today can be picked. The time picker has no such limit: the form checks it.
  const minimumDate = mode === 'date' ? new Date() : undefined;

  const press = () => {
    const start = value ?? new Date();
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: start,
        mode,
        is24Hour: true,
        minimumDate,
        onValueChange: (_event, picked) => onChange(picked),
      });
      return;
    }
    // The wheel shows a value at once: keep it, so "OK" alone is a choice.
    if (!value) onChange(start);
    setOpen(true);
  };

  return (
    <View style={{ gap: textField.labelGap }}>
      <Text
        style={[typography.bodyStrong, { fontSize: textField.labelFontSize, color: colors.text }]}
      >
        {label}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label} ${text || placeholder}`}
        onPress={press}
        style={{
          minHeight: textField.height,
          flexDirection: 'row',
          alignItems: 'center',
          gap: textField.gap,
          paddingHorizontal: textField.paddingHorizontal,
          borderRadius: radius.input,
          borderWidth: textField.borderWidth,
          borderColor: error ? colors.error : colors.line,
          backgroundColor: colors.surface,
        }}
      >
        <Feather
          name={mode === 'date' ? 'calendar' : 'clock'}
          size={textField.iconSize}
          color={colors.text}
        />
        <Text style={[typography.body, { flex: 1, color: text ? colors.text : colors.textMuted }]}>
          {text || placeholder}
        </Text>
      </Pressable>
      {open ? (
        <View>
          <DateTimePicker
            value={value ?? new Date()}
            mode={mode}
            display="spinner"
            minimumDate={minimumDate}
            onValueChange={(_event, picked) => onChange(picked)}
          />
          <Button label={doneLabel} variant="ghost" onPress={() => setOpen(false)} />
        </View>
      ) : null}
      <FieldError message={error} />
    </View>
  );
}
