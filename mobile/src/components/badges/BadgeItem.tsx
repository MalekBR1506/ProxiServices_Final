import Feather from '@expo/vector-icons/Feather';
import { Text, View } from 'react-native';

import { Badge } from '@/components/ui';
import { BADGE_ICONS, type BadgeId } from '@/lib/badges';
import { useTheme } from '@/lib/theme';

// One badge of the "Mes badges" screen: its icon, its name, a word that says if it is earned (never
// colour alone), how to earn it and, for a badge still to earn, where the user stands. Read as one stop.
export function BadgeItem({
  id,
  name,
  status,
  earned,
  howTo,
  progress,
}: Readonly<{
  id: BadgeId;
  name: string;
  status: string;
  earned: boolean;
  howTo: string;
  progress: string | null;
}>) {
  const { colors, typography, spacing, radius, avatar } = useTheme();
  const spoken = [name, status, howTo, progress].filter((part) => part !== null).join('. ');

  return (
    <View
      accessible
      accessibilityLabel={spoken}
      testID={`badge-${id}`}
      style={{ flexDirection: 'row', gap: spacing.md, paddingVertical: spacing.sm }}
    >
      <View
        style={{
          width: avatar.sizes.md,
          height: avatar.sizes.md,
          borderRadius: radius.full,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: earned ? colors.accentSoft : colors.surfaceAlt,
        }}
      >
        <Feather
          name={BADGE_ICONS[id]}
          size={spacing.lg + spacing.xs}
          color={earned ? colors.onAccentSoft : colors.textMuted}
        />
      </View>
      <View style={{ flex: 1, gap: spacing.xs }}>
        <View
          style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm }}
        >
          <Text style={[typography.bodyStrong, { color: colors.text }]}>{name}</Text>
          <Badge
            variant={earned ? 'good' : 'neutral'}
            icon={earned ? 'check-circle' : 'circle'}
            label={status}
          />
        </View>
        <Text style={[typography.body, { color: colors.textMuted }]}>{howTo}</Text>
        {progress !== null ? (
          <Text style={[typography.small, { color: colors.text }]}>{progress}</Text>
        ) : null}
      </View>
    </View>
  );
}
