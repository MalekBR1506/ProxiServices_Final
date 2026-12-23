import Feather from '@expo/vector-icons/Feather';
import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { textField, useTheme } from '@/lib/theme';

import { CODE_LENGTH } from './verify-email';

// Six boxes for the code sent by email. One invisible input lies over them: the digits go to the next
// box by themselves, and pasting (or the keyboard's suggestion) fills them all at once.
export function CodeBoxes({
  label,
  value,
  onChangeText,
  onSubmit,
  error,
}: Readonly<{
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  onSubmit: () => void;
  error?: string;
}>) {
  const { colors, typography, spacing, radius } = useTheme();
  const [focused, setFocused] = useState(false);
  const active = Math.min(value.length, CODE_LENGTH - 1);

  return (
    <View style={{ gap: textField.labelGap }}>
      <Text
        style={[typography.bodyStrong, { fontSize: textField.labelFontSize, color: colors.text }]}
      >
        {label}
      </Text>

      <View>
        {/* A number is read from left to right, in Arabic too. */}
        <View
          accessible={false}
          importantForAccessibility="no-hide-descendants"
          style={{ flexDirection: 'row', gap: spacing.sm, direction: 'ltr' }}
        >
          {Array.from({ length: CODE_LENGTH }, (_, index) => {
            const current = focused && index === active;
            const idle = current ? colors.primary : colors.line;
            return (
              <View
                key={index}
                style={{
                  flex: 1,
                  height: textField.height,
                  borderRadius: radius.input,
                  borderWidth: textField.borderWidth,
                  borderColor: error ? colors.error : idle,
                  backgroundColor: colors.surface,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text style={[typography.heading, { color: colors.text }]}>{value[index]}</Text>
              </View>
            );
          })}
        </View>
        <TextInput
          value={value}
          onChangeText={onChangeText}
          onSubmitEditing={onSubmit}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          autoFocus
          accessibilityLabel={label}
          keyboardType="number-pad"
          autoComplete="sms-otp"
          textContentType="oneTimeCode"
          autoCorrect={false}
          returnKeyType="done"
          selectionColor="transparent"
          cursorColor="transparent"
          // Invisible text, as small as it can be: a tap anywhere puts the cursor after it.
          style={[StyleSheet.absoluteFill, { color: 'transparent', fontSize: 1 }]}
        />
      </View>

      {error ? (
        <View
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          style={{ flexDirection: 'row', alignItems: 'center', gap: textField.errorGap }}
        >
          <Feather name="alert-triangle" size={spacing.lg} color={colors.error} />
          <Text
            style={[
              typography.small,
              { fontSize: textField.errorFontSize, color: colors.error, flexShrink: 1 },
            ]}
          >
            {error}
          </Text>
        </View>
      ) : null}
    </View>
  );
}
