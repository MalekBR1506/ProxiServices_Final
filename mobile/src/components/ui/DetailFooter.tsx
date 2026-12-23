import Feather from '@expo/vector-icons/Feather';
import { I18nManager, Pressable, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { chevronName, DETAIL_FOOTER_LABEL, tappableAccessibility } from '@/lib/affordance';
import { minTouchTarget, useTheme } from '@/lib/theme';

export type DetailFooterProps = Readonly<{
  onPress: () => void;
  // What a screen reader says: it names what opens ("Voir le détail de la réservation de Amine").
  accessibilityLabel: string;
  // The visible words; "Voir le détail" by default.
  label?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}>;

// The footer line of a card that has buttons of its own (BookingRow, RequestCard): a hairline, then
// "Voir le détail ›". It is the only part of such a card that opens the detail, so the card never
// holds a button inside a button, and the other buttons stay separate stops for a screen reader.
export function DetailFooter({
  onPress,
  accessibilityLabel,
  label = DETAIL_FOOTER_LABEL,
  style,
  testID,
}: DetailFooterProps) {
  const { colors, typography, spacing, radius } = useTheme();

  return (
    <View style={[{ marginTop: spacing.md }, style]}>
      <View
        style={{ height: 1, backgroundColor: colors.line }}
        importantForAccessibility="no"
        accessibilityElementsHidden
      />
      <Pressable
        {...tappableAccessibility(accessibilityLabel)}
        testID={testID}
        onPress={onPress}
        style={({ pressed }) => [
          {
            minHeight: minTouchTarget,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: spacing.md,
            borderRadius: radius.thumbnail,
          },
          pressed ? { backgroundColor: colors.surfaceAlt } : null,
        ]}
      >
        <Text style={[typography.bodyStrong, { color: colors.accentText }]}>{label}</Text>
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Feather name={chevronName(I18nManager.isRTL)} size={22} color={colors.accentText} />
        </View>
      </Pressable>
    </View>
  );
}
