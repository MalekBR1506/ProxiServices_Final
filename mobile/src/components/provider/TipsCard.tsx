import Feather from '@expo/vector-icons/Feather';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { Card } from '@/components/ui';
import { tipKey, type TipCode } from '@/lib/provider-tips';
import { useTheme } from '@/lib/theme';

// "Conseils": up to 3 tips from the numbers of the provider. Nothing is shown when there is no tip.
export function TipsCard({ tips }: Readonly<{ tips: readonly TipCode[] }>) {
  const { t } = useTranslation();
  const { colors, typography, spacing } = useTheme();
  if (tips.length === 0) return null;

  return (
    <Card testID="tips-card">
      <View style={{ gap: spacing.sm }}>
        <Text accessibilityRole="header" style={[typography.title, { color: colors.text }]}>
          {t('providerTips.tipsTitle')}
        </Text>
        {tips.map((code) => (
          <View
            key={code}
            style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' }}
          >
            <Feather name="zap" size={20} color={colors.primary} style={{ marginTop: 2 }} />
            <Text style={[typography.body, { color: colors.text, flex: 1 }]}>
              {t(tipKey(code))}
            </Text>
          </View>
        ))}
      </View>
    </Card>
  );
}
