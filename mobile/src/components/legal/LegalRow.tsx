import Feather from '@expo/vector-icons/Feather';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { I18nManager, Text, View } from 'react-native';

import { Card } from '@/components/ui';
import { useTheme } from '@/lib/theme';

// The "Confidentialité et conditions" row of the Profil tab of a client and the Compte tab of a
// provider: a shield, the label and a chevron, like the other rows. It opens app/(app)/legal.tsx.
export function LegalRow() {
  const router = useRouter();
  const { t } = useTranslation();
  const { colors, typography, spacing } = useTheme();

  return (
    <Card
      size="sm"
      onPress={() => router.push('/legal')}
      accessibilityLabel={t('legal.title')}
      testID="legal-row"
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <Feather name="shield" size={22} color={colors.text} />
        <Text style={[typography.bodyStrong, { color: colors.text, flex: 1 }]}>
          {t('legal.title')}
        </Text>
        <Feather
          name={I18nManager.isRTL ? 'chevron-left' : 'chevron-right'}
          size={22}
          color={colors.textMuted}
        />
      </View>
    </Card>
  );
}
