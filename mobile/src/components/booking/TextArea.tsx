import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';

import { textField, useTheme } from '@/lib/theme';

import { FieldError } from './FieldError';

// A field of several lines, with the look of TextField (which holds one line only).
export function TextArea({
  label,
  value,
  onChangeText,
  placeholder,
  maxLength,
  error,
  testID,
}: Readonly<{
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder: string;
  maxLength: number;
  error?: string;
  testID?: string;
}>) {
  const { colors, typography, radius } = useTheme();
  const [focused, setFocused] = useState(false);
  const idle = focused ? colors.primary : colors.line;

  return (
    <View style={{ gap: textField.labelGap }}>
      <Text
        style={[typography.bodyStrong, { fontSize: textField.labelFontSize, color: colors.text }]}
      >
        {label}
      </Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        accessibilityLabel={label}
        testID={testID}
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        selectionColor={colors.primary}
        maxLength={maxLength}
        multiline
        textAlignVertical="top"
        style={[
          typography.body,
          {
            minHeight: textField.height * 2,
            padding: textField.paddingHorizontal,
            borderRadius: radius.input,
            borderWidth: textField.borderWidth,
            borderColor: error ? colors.error : idle,
            backgroundColor: colors.surface,
            color: colors.text,
          },
        ]}
      />
      <FieldError message={error} />
    </View>
  );
}
