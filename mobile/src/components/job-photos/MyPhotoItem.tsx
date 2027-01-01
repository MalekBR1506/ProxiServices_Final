import { Image } from 'expo-image';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Switch, Text, View } from 'react-native';

import { Badge, useToast } from '@/components/ui';
import { mediaUrl } from '@/lib/api';
import {
  jobPhotoErrorKey,
  kindLabelKey,
  setJobPhotoPublic,
  type MyJobPhoto,
} from '@/lib/job-photos';
import { minTouchTarget, useTheme } from '@/lib/theme';

// One photo of "Mes réalisations": the photo, its word ("Avant", "Après"), the service of the job, and
// a switch "Visible sur mon profil" (PATCH .../photos/{id} { isPublic }). The switch moves at once and
// goes back if the server refuses, with a message.
export function MyPhotoItem({ photo }: Readonly<{ photo: MyJobPhoto }>) {
  const { t } = useTranslation();
  const { colors, typography, spacing, radius, avatar } = useTheme();
  const toast = useToast();
  const [isPublic, setIsPublic] = useState(photo.isPublic);
  const [busy, setBusy] = useState(false);

  const change = async (next: boolean) => {
    setIsPublic(next);
    setBusy(true);
    try {
      await setJobPhotoPublic(photo.booking.id, photo.id, next);
      toast.show(t(next ? 'jobPhotos.madePublic' : 'jobPhotos.madePrivate'), 'success');
    } catch (error) {
      setIsPublic(!next);
      toast.show(t(jobPhotoErrorKey(error)), 'error');
    } finally {
      setBusy(false);
    }
  };

  const kind = t(kindLabelKey(photo.kind));

  return (
    <View
      testID={`my-photo-${photo.id}`}
      style={{ flexDirection: 'row', gap: spacing.md, paddingVertical: spacing.sm }}
    >
      <Image
        source={{ uri: mediaUrl(photo.url) ?? undefined }}
        contentFit="cover"
        accessibilityLabel={t('jobPhotos.photoLabel', { kind })}
        style={{
          width: avatar.sizes.xl,
          height: avatar.sizes.xl,
          borderRadius: radius.thumbnail,
          backgroundColor: colors.surfaceAlt,
        }}
      />
      <View style={{ flex: 1, gap: spacing.xs }}>
        <Badge variant="neutral" label={kind} />
        {photo.booking.serviceTitle ? (
          <Text style={[typography.body, { color: colors.text }]} numberOfLines={2}>
            {photo.booking.serviceTitle}
          </Text>
        ) : null}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.sm,
            minHeight: minTouchTarget,
          }}
        >
          <Text style={[typography.small, { color: colors.textMuted, flex: 1 }]}>
            {t(isPublic ? 'jobPhotos.public' : 'jobPhotos.private')}
          </Text>
          <Switch
            value={isPublic}
            disabled={busy}
            onValueChange={(next) => void change(next)}
            accessibilityLabel={t('jobPhotos.showOnProfile', { kind })}
            trackColor={{ true: colors.primary, false: colors.line }}
            thumbColor={colors.surface}
            ios_backgroundColor={colors.line}
          />
        </View>
      </View>
    </View>
  );
}
