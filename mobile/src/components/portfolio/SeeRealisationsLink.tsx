import Feather from '@expo/vector-icons/Feather';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { I18nManager, Pressable, Text } from 'react-native';

import { profileSharePath } from '@/lib/portfolio';
import { minTouchTarget, useTheme } from '@/lib/theme';

// "Voir ses réalisations": the link from the public page of a provider to their social profile
// (app/(app)/portfolio/[providerId].tsx). One line with a chevron that follows the reading direction.
export function SeeRealisationsLink({ providerId }: Readonly<{ providerId: string }>) {
  const router = useRouter();
  const { t } = useTranslation();
  const { colors, typography, spacing } = useTheme();

  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={t('portfolio.seeAll')}
      onPress={() => router.push(profileSharePath(providerId) as never)}
      testID="see-realisations"
      style={({ pressed }) => ({
        minHeight: minTouchTarget,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: spacing.sm,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Text style={[typography.bodyStrong, { color: colors.accentText }]}>
        {t('portfolio.seeAll')}
      </Text>
      <Feather
        name={I18nManager.isRTL ? 'chevron-left' : 'chevron-right'}
        size={22}
        color={colors.accentText}
      />
    </Pressable>
  );
}
