import Feather from '@expo/vector-icons/Feather';
import { Text, View } from 'react-native';

import { useTheme } from '@/lib/theme';

// One line above a list or a card that stayed on screen after a reload failed: what failed and why.
export function RefreshNotice({ message }: Readonly<{ message: string | null }>) {
  const { colors, typography, spacing } = useTheme();
  if (message === null) return null;
  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}
    >
      <Feather name="alert-circle" size={spacing.lg} color={colors.error} />
      <Text style={[typography.small, { color: colors.error, flexShrink: 1 }]}>{message}</Text>
    </View>
  );
}
