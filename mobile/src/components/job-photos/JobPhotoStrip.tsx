import { Image } from 'expo-image';
import { useTranslation } from 'react-i18next';
import { ScrollView, Text, View } from 'react-native';

import { Badge } from '@/components/ui';
import { mediaUrl } from '@/lib/api';
import { kindLabelKey, readJobPhotos } from '@/lib/job-photos';
import { useTheme } from '@/lib/theme';

// "Photos du travail": a row of the before / after photos of a job, each with its word ("Avant",
// "Après"), in the admin report sheet. Nothing when there is no photo.
export function JobPhotoStrip({ photos }: Readonly<{ photos: unknown }>) {
  const { t } = useTranslation();
  const { colors, typography, spacing, radius, avatar } = useTheme();
  const list = readJobPhotos(photos);
  if (list.length === 0) return null;
  const side = avatar.sizes.xl;

  return (
    <View style={{ gap: spacing.sm }} testID="job-photo-strip">
      <Text style={[typography.bodyStrong, { color: colors.text }]}>{t('jobPhotos.title')}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          {list.map((photo) => (
            <View key={photo.id} style={{ gap: spacing.xs }}>
              <Image
                source={{ uri: mediaUrl(photo.url) ?? undefined }}
                contentFit="cover"
                accessibilityLabel={t('jobPhotos.photoLabel', {
                  kind: t(kindLabelKey(photo.kind)),
                })}
                style={{
                  width: side,
                  height: side,
                  borderRadius: radius.thumbnail,
                  backgroundColor: colors.surfaceAlt,
                }}
              />
              <Badge variant="neutral" label={t(kindLabelKey(photo.kind))} />
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}
