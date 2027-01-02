import Feather from '@expo/vector-icons/Feather';
import { Pressable, Text, type StyleProp, type ViewStyle } from 'react-native';

import { minTouchTarget, useTheme } from '@/lib/theme';

export type ChipProps = Readonly<{
  label: string;
  selected?: boolean;
  onPress?: () => void;
  // Feather icon before the label.
  icon?: keyof typeof Feather.glyphMap;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  // What a tap does, read after the label by the screen reader.
  accessibilityHint?: string;
}>;

// Filter chip. Selected = deep olive (olive in dark mode, where deep olive is darker than the page).
export function Chip({
  label,
  selected = false,
  onPress,
  icon,
  style,
  testID,
  accessibilityHint,
}: ChipProps) {
  const { colors, typography, radius, chip, isDark } = useTheme();

  const selectedBackground = isDark ? colors.primary : colors.primaryDeep;
  const selectedText = isDark ? colors.onPrimary : colors.surface;
  const background = selected ? selectedBackground : colors.surface;
  const foreground = selected ? selectedText : colors.text;
  const border = selected ? selectedBackground : colors.line;

  // The chip is about 40 high: the hit area is widened to the 48 minimum.
  const height = chip.paddingVertical * 2 + chip.borderWidth * 2 + typography.small.lineHeight;
  const hitSlop = Math.max(0, (minTouchTarget - height) / 2);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ selected }}
      hitSlop={{ top: hitSlop, bottom: hitSlop }}
      testID={testID}
      onPress={onPress}
      style={[
        {
          alignSelf: 'flex-start',
          flexDirection: 'row',
          alignItems: 'center',
          gap: chip.gap,
          paddingVertical: chip.paddingVertical,
          paddingHorizontal: chip.paddingHorizontal,
          borderRadius: radius.full,
          borderWidth: chip.borderWidth,
          borderColor: border,
          backgroundColor: background,
        },
        style,
      ]}
    >
      {icon ? <Feather name={icon} size={chip.iconSize} color={foreground} /> : null}
      <Text style={[typography.bodyStrong, { fontSize: chip.fontSize, color: foreground }]}>
        {label}
      </Text>
    </Pressable>
  );
}
