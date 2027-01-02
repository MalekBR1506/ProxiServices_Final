import Feather from '@expo/vector-icons/Feather';
import { Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/lib/theme';

type FeatherName = keyof typeof Feather.glyphMap;

export type StatusVariant = 'good' | 'warning' | 'critical';
export type BadgeVariant = 'trade' | 'neutral' | StatusVariant;

// Every badge shows a word (`label`): the colour alone never carries the meaning.
// Status badges (good / warning / critical) also always show an icon: a default one is used unless
// you pass another.
export type BadgeProps = Readonly<{
  label: string;
  variant?: BadgeVariant;
  // Feather icon before the label. Optional for `trade` and `neutral`, always shown for status.
  icon?: FeatherName;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}>;

const STATUS_ICONS: Record<StatusVariant, FeatherName> = {
  good: 'check-circle',
  warning: 'alert-triangle',
  critical: 'x-circle',
};

function isStatus(variant: BadgeVariant): variant is StatusVariant {
  return variant === 'good' || variant === 'warning' || variant === 'critical';
}

export function Badge({ label, variant = 'neutral', icon, style, testID }: BadgeProps) {
  const { colors, typography, radius, badge } = useTheme();

  let background = colors.surfaceAlt;
  let foreground = colors.text;
  if (variant === 'trade') {
    background = colors.accentSoft;
    foreground = colors.onAccentSoft;
  } else if (isStatus(variant)) {
    background = colors.status[variant].background;
    foreground = colors.status[variant].foreground;
  }

  const status = isStatus(variant);
  const iconName = icon ?? (isStatus(variant) ? STATUS_ICONS[variant] : undefined);
  const font = status ? typography.button : typography.bodyStrong;

  return (
    <View
      accessible
      accessibilityLabel={label}
      testID={testID}
      style={[
        {
          alignSelf: 'flex-start',
          flexDirection: 'row',
          alignItems: 'center',
          gap: badge.gap,
          paddingVertical: status ? badge.statusPaddingVertical : badge.paddingVertical,
          paddingHorizontal: status ? badge.statusPaddingHorizontal : badge.paddingHorizontal,
          borderRadius: radius.full,
          backgroundColor: background,
        },
        style,
      ]}
    >
      {iconName ? <Feather name={iconName} size={badge.iconSize} color={foreground} /> : null}
      {/* Shrinks inside a narrow parent: a long label (Arabic, English) wraps instead of overflowing. */}
      <Text
        numberOfLines={2}
        style={[font, { flexShrink: 1, fontSize: badge.fontSize, color: foreground }]}
      >
        {label}
      </Text>
    </View>
  );
}
