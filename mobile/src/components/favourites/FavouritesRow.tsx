import Feather from '@expo/vector-icons/Feather';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { I18nManager, Text, View } from 'react-native';

import { Card } from '@/components/ui';
import { useTheme } from '@/lib/theme';

// The "Mes favoris" row of the client Profil tab: a heart, the label and a chevron, like the other rows
// of the app. It opens the screen app/(app)/favourites.tsx. Only the client tab shows it.
export function FavouritesRow() {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors, typography, spacing } = useTheme();
  const label = t('favourites.title');

  return (
    <Card
      size="sm"
      onPress={() => router.push('/favourites')}
      accessibilityLabel={label}
      testID="favourites-row"
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <Feather name="heart" size={22} color={colors.text} />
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
