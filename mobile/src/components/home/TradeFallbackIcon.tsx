import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, View } from 'react-native';

import { useTheme } from '@/lib/theme';

import { tradeFallbackColors, tradeIconName } from './trade-fallback';

// The icon of a trade that has no photo, centred on its tile. Decorative: screen readers skip it (the
// card already has its own label). Draws nothing when the icon name is missing or unknown. `lift` moves
// it up by that many points, to keep it above the text of a card.
export function TradeFallbackIcon({
  icon,
  size,
  lift = 0,
}: Readonly<{ icon: string | null | undefined; size: number; lift?: number }>) {
  const { colors, isDark } = useTheme();
  const name = tradeIconName(icon);
  if (name === null) return null;

  return (
    <View
      pointerEvents="none"
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        StyleSheet.absoluteFill,
        { alignItems: 'center', justifyContent: 'center', paddingBottom: lift },
      ]}
    >
      <Ionicons name={name} size={size} color={tradeFallbackColors(colors, isDark).icon} />
    </View>
  );
}
