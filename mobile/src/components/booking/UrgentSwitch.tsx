import { Pressable, Switch, Text, View } from 'react-native';

import { minTouchTarget, useTheme } from '@/lib/theme';

import { FieldError } from './FieldError';

// "C'est urgent": a switch with a title and a line that says what it does. The whole row is the
// button (a 48 pt target), the switch only shows its state. Off and disabled when the day is closed.
export function UrgentSwitch({
  label,
  hint,
  value,
  disabled,
  error,
  onChange,
}: Readonly<{
  label: string;
  hint: string;
  value: boolean;
  disabled: boolean;
  error?: string;
  onChange: (value: boolean) => void;
}>) {
  const { colors, typography, spacing, radius } = useTheme();

  return (
    <View style={{ gap: spacing.sm }}>
      <Pressable
        accessibilityRole="switch"
        accessibilityLabel={label}
        accessibilityHint={hint}
        accessibilityState={{ checked: value, disabled }}
        disabled={disabled}
        onPress={() => onChange(!value)}
        style={{
          minHeight: minTouchTarget,
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.md,
          padding: spacing.md,
          borderRadius: radius.thumbnail,
          borderWidth: 1,
          borderColor: value ? colors.primary : colors.line,
          backgroundColor: colors.surface,
          opacity: disabled ? 0.6 : 1,
        }}
      >
        <View style={{ flex: 1, gap: spacing.xs }}>
          <Text style={[typography.bodyStrong, { color: colors.text }]}>{label}</Text>
          <Text style={[typography.small, { color: colors.textMuted }]}>{hint}</Text>
        </View>
        <View pointerEvents="none" importantForAccessibility="no-hide-descendants">
          <Switch
            value={value}
            disabled={disabled}
            trackColor={{ false: colors.line, true: colors.primary }}
            thumbColor={colors.surface}
          />
        </View>
      </Pressable>
      <FieldError message={error} />
    </View>
  );
}
