import Feather from '@expo/vector-icons/Feather';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { I18nManager, Text, View } from 'react-native';

import { Card } from '@/components/ui';
import { useTheme } from '@/lib/theme';

// The "Mes badges" row of the client Profil tab and of the provider Compte tab: an award icon, the
// label and a chevron, like the "Mes favoris" row. It opens app/(app)/badges.tsx.
export function MyBadgesRow() {
  const router = useRouter();
  const { t } = useTranslation();
  const { colors, typography, spacing } = useTheme();
  const label = t('badges.screen.row');

  return (
    <Card
      size="sm"
      onPress={() => router.push('/badges')}
      accessibilityLabel={label}
      testID="badges-row"
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <Feather name="award" size={22} color={colors.text} />
        <Text style={[typography.bodyStrong, { color: colors.text, flex: 1 }]}>{label}</Text>
        <Feather
          name={I18nManager.isRTL ? 'chevron-left' : 'chevron-right'}
          size={22}
          color={colors.textMuted}
        />
      </View>
    </Card>
  );
}
