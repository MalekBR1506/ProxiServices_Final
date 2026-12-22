import Feather from '@expo/vector-icons/Feather';
import type { ReactNode } from 'react';
import { I18nManager, Pressable, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import {
  chevronName,
  rowLabel,
  TAPPABLE_MIN_HEIGHT,
  tappableAccessibility,
} from '@/lib/affordance';
import { useTheme } from '@/lib/theme';

export type ListRowProps = Readonly<{
  title: string;
  subtitle?: string;
  // A short value at the end, before the chevron ("12 DT", "Français").
  value?: string;
  // Feather icon, or any element, at the start.
  icon?: keyof typeof Feather.glyphMap;
  leading?: ReactNode;
  // With `onPress` the row is a button: chevron, pressed state, role and label. Without it, it is only
  // text, with no chevron.
  onPress?: () => void;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}>;

// One line of a list or of a settings screen. A tappable row shows a chevron and a pressed background
// (the colour changes, not only the opacity), and is at least 44 pt high.
export function ListRow({
  title,
  subtitle,
  value,
  icon,
  leading,
  onPress,
  accessibilityHint,
  style,
  testID,
}: ListRowProps) {
  const { colors, typography, spacing, radius } = useTheme();

  const content = (
    <>
      {leading ?? (icon ? <Feather name={icon} size={22} color={colors.primary} /> : null)}
      <View style={{ flex: 1, gap: spacing.xs }}>
        <Text style={[typography.bodyStrong, { color: colors.text }]}>{title}</Text>
        {subtitle ? (
          <Text style={[typography.small, { color: colors.textMuted }]}>{subtitle}</Text>
        ) : null}
      </View>
      {value ? <Text style={[typography.body, { color: colors.textMuted }]}>{value}</Text> : null}
      {onPress ? (
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Feather name={chevronName(I18nManager.isRTL)} size={22} color={colors.textMuted} />
        </View>
      ) : null}
    </>
  );

  const base: ViewStyle = {
    minHeight: TAPPABLE_MIN_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.thumbnail,
  };

  if (!onPress) {
    return (
      <View
        accessible
        accessibilityLabel={rowLabel(title, subtitle, value)}
        testID={testID}
        style={[base, style]}
      >
        {content}
      </View>
    );
  }

  return (
    <Pressable
      {...tappableAccessibility(rowLabel(title, subtitle, value), accessibilityHint)}
      testID={testID}
      onPress={onPress}
      style={({ pressed }) => [
        base,
        pressed ? { backgroundColor: colors.surfaceAlt } : null,
        style,
      ]}
    >
      {content}
    </Pressable>
  );
}
