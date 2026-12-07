import Feather from '@expo/vector-icons/Feather';
import { Text } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { dur, ease, useReduceMotion } from '@/lib/motion';
import { useTheme } from '@/lib/theme';

// The message of a form that failed as a whole (wrong password, no network...), shown just above the
// submit button: an alert icon and the text in the error colour. A toast is not used for errors: it
// hid behind the keyboard. It fades in gently (no bounce) and is announced by screen readers.
// Nothing is shown without a message.
export function FormError({ message }: Readonly<{ message?: string }>) {
  const { colors, typography, spacing } = useTheme();
  const reduceMotion = useReduceMotion();

  if (!message) return null;

  return (
    <Animated.View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      entering={reduceMotion ? undefined : FadeIn.duration(dur.fast).easing(ease)}
      style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm }}
    >
      <Feather
        name="alert-circle"
        size={spacing.lg}
        color={colors.error}
        style={{ marginTop: (typography.body.lineHeight - spacing.lg) / 2 }}
      />
      <Text style={[typography.body, { flex: 1, color: colors.error }]}>{message}</Text>
    </Animated.View>
  );
}
