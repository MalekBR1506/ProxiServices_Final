import Feather from '@expo/vector-icons/Feather';
import { Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { lightColors, useTheme } from '@/lib/theme';

export type StatTileProps = Readonly<{
  label: string;
  // The big number, already formatted ('342', '4,8').
  value: string;
  // Line under the number, for example '+12 % ce mois'.
  delta?: string;
  // Feather icon before the delta. Default: a chevron up.
  deltaIcon?: keyof typeof Feather.glyphMap;
  // `alert` is the dark tile for things to handle (18-admin-overview.png, "À traiter").
  tone?: 'default' | 'alert';
  style?: StyleProp<ViewStyle>;
  testID?: string;
}>;

// The alert tile is dark in both light and dark mode, so its text uses the light-mode tokens
// (like the floating tab bar): they do not flip with the mode.
const ALERT = {
  background: lightColors.primaryDeep,
  label: lightColors.onDarkMuted,
  value: lightColors.onPrimary,
  delta: lightColors.onPrimary,
  icon: lightColors.accentSoft,
} as const;

export function StatTile({
  label,
  value,
  delta,
  deltaIcon = 'chevron-up',
  tone = 'default',
  style,
  testID,
}: StatTileProps) {
  const { colors, typography, statTile } = useTheme();
  const alert = tone === 'alert';

  const labelColor = alert ? ALERT.label : colors.textMuted;
  const valueColor = alert ? ALERT.value : colors.text;
  const deltaColor = alert ? ALERT.delta : colors.textMuted;
  const iconColor = alert ? ALERT.icon : colors.textMuted;
  const spoken = delta ? `${label}, ${value}, ${delta}` : `${label}, ${value}`;

  return (
    <View
      accessible
      accessibilityLabel={spoken}
      testID={testID}
      style={[
        {
          padding: statTile.padding,
          borderRadius: statTile.radius,
          backgroundColor: alert ? ALERT.background : colors.surface,
        },
        style,
      ]}
    >
      <Text style={[typography.small, { fontSize: statTile.labelFontSize, color: labelColor }]}>
        {label}
      </Text>
      <Text
        style={[
          typography.number,
          {
            fontSize: statTile.numberFontSize,
            lineHeight: statTile.numberLineHeight,
            color: valueColor,
            marginTop: statTile.gap,
            marginBottom: statTile.gap,
          },
        ]}
      >
        {value}
      </Text>
      {delta ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: statTile.deltaGap }}>
          <Feather name={deltaIcon} size={statTile.deltaIconSize} color={iconColor} />
          <Text style={[typography.small, { color: deltaColor, flexShrink: 1 }]}>{delta}</Text>
        </View>
      ) : null}
    </View>
  );
}
