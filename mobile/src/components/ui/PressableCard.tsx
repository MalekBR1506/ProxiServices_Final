import Feather from '@expo/vector-icons/Feather';
import type { ReactNode } from 'react';
import { I18nManager, View, type StyleProp, type ViewStyle } from 'react-native';

import { chevronName } from '@/lib/affordance';
import { useTheme } from '@/lib/theme';

import { Card, type CardSize } from './Card';

export type PressableCardProps = Readonly<{
  children: ReactNode;
  onPress: () => void;
  // What a screen reader says for the card: required, like for any button.
  accessibilityLabel: string;
  // What the tap does, when the label alone does not say it ("Ouvre la réservation").
  accessibilityHint?: string;
  size?: CardSize;
  // Hide the chevron only when something else already shows that the card can be tapped.
  showChevron?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}>;

// A card that opens something: the content, then a chevron at the end, the press scale of `Card` and a
// button role with its label and hint. A card that does nothing stays a plain `Card`: no chevron.
export function PressableCard({
  children,
  onPress,
  accessibilityLabel,
  accessibilityHint,
  size,
  showChevron = true,
  style,
  testID,
}: PressableCardProps) {
  const { colors, spacing } = useTheme();

  return (
    <Card
      size={size}
      style={style}
      testID={testID}
      onPress={onPress}
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <View style={{ flex: 1 }}>{children}</View>
        {showChevron ? (
          <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <Feather name={chevronName(I18nManager.isRTL)} size={22} color={colors.textMuted} />
          </View>
        ) : null}
      </View>
    </Card>
  );
}
