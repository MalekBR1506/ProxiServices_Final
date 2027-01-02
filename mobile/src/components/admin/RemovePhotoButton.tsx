import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { Avatar, Button, Sheet, useToast } from '@/components/ui';
import { removeProviderPhoto } from '@/lib/admin-photo';
import { photoErrorKey } from '@/lib/profile-photo';
import { useTheme } from '@/lib/theme';

// For an admin, on a provider of the admin list: the photo of the provider and "Retirer la photo",
// which asks for a confirmation, then removes it (lib/admin-photo.ts). Shows nothing when the provider
// has no photo. `onRemoved` lets the list show the initials at once.
//
//   <RemovePhotoButton providerId={provider.id} name={provider.name} avatarUrl={provider.avatarUrl} />
export function RemovePhotoButton({
  providerId,
  name,
  avatarUrl,
  onRemoved,
}: Readonly<{
  providerId: string;
  name: string;
  avatarUrl: string | null | undefined;
  onRemoved?: () => void;
}>) {
  const { t } = useTranslation();
  const { colors, typography, spacing } = useTheme();
  const toast = useToast();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [removed, setRemoved] = useState(false);

  if (!avatarUrl || removed) return null;

  const remove = async () => {
    setBusy(true);
    try {
      await removeProviderPhoto(providerId);
      setRemoved(true);
      setConfirming(false);
      toast.show(t('photo.adminRemoved'), 'success');
      onRemoved?.();
    } catch (error) {
      toast.show(t(photoErrorKey(error)), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
      <Avatar key={avatarUrl} name={name} source={avatarUrl} size="md" />
      <Button
        label={t('photo.adminRemove')}
        variant="ghost"
        size="sm"
        icon="user-x"
        arrow={false}
        onPress={() => setConfirming(true)}
      />
      <Sheet
        visible={confirming}
        onClose={() => (busy ? undefined : setConfirming(false))}
        title={t('photo.adminConfirmTitle', { name })}
        closeLabel={t('buttons.close')}
      >
        <View style={{ gap: spacing.md }}>
          <Text style={[typography.body, { color: colors.textMuted }]}>
            {t('photo.adminConfirmText')}
          </Text>
          <Button
            label={t('photo.adminRemove')}
            variant="critical"
            arrow={false}
            loading={busy}
            onPress={remove}
          />
          <Button
            label={t('buttons.cancel')}
            variant="ghost"
            arrow={false}
            disabled={busy}
            onPress={() => setConfirming(false)}
          />
        </View>
      </Sheet>
    </View>
  );
}
