import Feather from '@expo/vector-icons/Feather';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { I18nManager, Text, View } from 'react-native';

import { Card } from '@/components/ui';
import { useTheme } from '@/lib/theme';

// The row of the admin overview that opens the history of the admin actions. It is a component of its
// own so the overview screen only has to render <HistoryLink />.
export function HistoryLink() {
  const router = useRouter();
  const { t } = useTranslation();
  const { colors, typography, spacing } = useTheme();

  return (
    <Card
      size="sm"
      style={{ marginTop: spacing.lg }}
      onPress={() => router.push('/history')}
      accessibilityLabel={t('admin.history.title')}
      testID="history-link"
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <Feather name="clock" size={22} color={colors.text} />
        <Text style={[typography.bodyStrong, { color: colors.text, flex: 1 }]}>
          {t('admin.history.title')}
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
