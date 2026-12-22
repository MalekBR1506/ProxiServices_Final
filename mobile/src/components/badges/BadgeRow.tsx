import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { Badge } from '@/components/ui';
import { BADGE_ICONS, badgeText, type AnyBadge } from '@/lib/badges';
import { useTheme } from '@/lib/theme';

// The text of each badge, in the language of the app: for the row below, and for the spoken label of a
// card that reads as one block.
export function badgeLabels(t: TFunction, badges: readonly AnyBadge[]): string[] {
  return badges.map((badge) => {
    const { key, params } = badgeText(badge);
    return t(key, params);
  });
}

// A wrapping row of small badges: a Feather icon and a word each (never colour alone), in the neutral
// style so they do not look like a status. Nothing at all when there is no badge. With `label`, the
// row is read as one stop with that text (it names the badges: see badgeLabels).
export function BadgeRow({
  badges,
  label,
  style,
  testID,
}: Readonly<{
  badges: readonly AnyBadge[];
  label?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}>) {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  if (badges.length === 0) return null;
  const labels = badgeLabels(t, badges);

  return (
    <View
      testID={testID}
      accessible={label !== undefined}
      accessibilityLabel={label}
      style={[{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }, style]}
    >
      {badges.map((badge, index) => (
        <Badge
          key={badge.id}
          variant="neutral"
          icon={BADGE_ICONS[badge.id]}
          label={labels[index]}
        />
      ))}
    </View>
  );
}
