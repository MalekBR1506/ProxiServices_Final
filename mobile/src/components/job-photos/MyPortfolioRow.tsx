import Feather from '@expo/vector-icons/Feather';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { I18nManager, Text, View } from 'react-native';

import { Card } from '@/components/ui';
import { useTheme } from '@/lib/theme';

// The "Mes réalisations" row of the provider Compte tab: an image icon, the label and a chevron, like
// the other rows. It opens app/(app)/portfolio.tsx.
export function MyPortfolioRow() {
  const router = useRouter();
  const { t } = useTranslation();
  const { colors, typography, spacing } = useTheme();
  const label = t('jobPhotos.myTitle');

  return (
    <Card
      size="sm"
      onPress={() => router.push('/portfolio')}
      accessibilityLabel={label}
      testID="portfolio-row"
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <Feather name="image" size={22} color={colors.text} />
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
