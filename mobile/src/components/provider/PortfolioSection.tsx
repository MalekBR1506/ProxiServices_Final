import { Image } from 'expo-image';
import { useTranslation } from 'react-i18next';
import { Text, useWindowDimensions, View } from 'react-native';

import { Badge } from '@/components/ui';
import { mediaUrl } from '@/lib/api';
import { kindLabelKey, readPortfolio } from '@/lib/job-photos';
import { useTheme } from '@/lib/theme';

// "Réalisations" on the public provider page: the job photos the provider chose to make public, two
// per row, each with its word ("Avant", "Après"). Nothing at all, not even the title, when there is
// none. Only the photos of `portfolio` are shown, and lib/job-photos.ts drops any that is not public.
export function PortfolioSection({ portfolio }: Readonly<{ portfolio: unknown }>) {
  const { t } = useTranslation();
  const { colors, typography, spacing, radius } = useTheme();
  const { width } = useWindowDimensions();
  const photos = readPortfolio(portfolio);
  if (photos.length === 0) return null;
  // Two columns inside the page padding, with one gap between them.
  const side = Math.floor((width - spacing.page * 2 - spacing.sm) / 2);

  return (
    <View style={{ gap: spacing.sm }} testID="provider-portfolio">
      <Text accessibilityRole="header" style={[typography.heading, { color: colors.text }]}>
        {t('jobPhotos.portfolioTitle')}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        {photos.map((photo) => (
          <View key={photo.id} style={{ width: side }}>
            <Image
              source={{ uri: mediaUrl(photo.url) ?? undefined }}
              contentFit="cover"
              accessibilityLabel={t('jobPhotos.photoLabel', { kind: t(kindLabelKey(photo.kind)) })}
              style={{
                width: side,
                height: side,
                borderRadius: radius.thumbnail,
                backgroundColor: colors.surfaceAlt,
              }}
            />
            <Badge
              variant="neutral"
              label={t(kindLabelKey(photo.kind))}
              style={{ position: 'absolute', top: spacing.sm, start: spacing.sm }}
            />
          </View>
        ))}
      </View>
    </View>
  );
}
