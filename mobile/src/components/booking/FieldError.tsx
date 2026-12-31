import Feather from '@expo/vector-icons/Feather';
import { Text, View } from 'react-native';

import { textField, useTheme } from '@/lib/theme';

// The error line under a field, the same as the one of TextField: an alert icon and the message.
export function FieldError({ message }: Readonly<{ message?: string }>) {
  const { colors, typography, spacing } = useTheme();

  if (!message) return null;

  return (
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
        {message}
      </Text>
    </View>
  );
}
