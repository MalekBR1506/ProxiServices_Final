import { useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Text, View } from 'react-native';

import { Button, Sheet, useToast } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { prepareAvatar } from '@/lib/photo-prepare';
import { deleteAvatar, photoErrorKey, uploadAvatar } from '@/lib/profile-photo';
import { useTheme } from '@/lib/theme';

import { FaceCamera, type Picture } from './FaceCamera';

type Denied = 'camera' | 'gallery' | null;

// "Changer la photo" on the Profil tab of a client and of a provider. It opens a sheet with
// "Prendre une photo" (FaceCamera, with the face frame) and "Choisir dans la galerie", and
// "Supprimer la photo" when there is one. The picture is cut to a square, compressed
// (lib/photo-prepare.ts) and sent (PUT /api/account/avatar); the user in useAuth gets the new URL, so
// every avatar of the app shows it at once. A refused permission shows a short message in the sheet,
// with a link to the settings; the other choice still works.
export function ChangePhotoButton() {
  const { t } = useTranslation();
  const { colors, typography, spacing } = useTheme();
  const { user, updateUser } = useAuth();
  const toast = useToast();
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const [choosing, setChoosing] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [denied, setDenied] = useState<Denied>(null);
  const [busy, setBusy] = useState(false);

  if (!user) return null;
  const hasPhoto = Boolean(user.avatarUrl);

  const openSheet = () => {
    setDenied(null);
    setChoosing(true);
  };

  const send = async (picture: Picture) => {
    setBusy(true);
    try {
      const avatarUrl = await uploadAvatar(await prepareAvatar(picture));
      await updateUser({ avatarUrl });
      setChoosing(false);
      toast.show(t('photo.saved'), 'success');
    } catch (error) {
      toast.show(t(photoErrorKey(error)), 'error');
    } finally {
      setBusy(false);
    }
  };

  const takePhoto = async () => {
    setDenied(null);
    const permission = cameraPermission?.granted
      ? cameraPermission
      : await requestCameraPermission();
    if (!permission.granted) {
      setDenied('camera');
      return;
    }
    setChoosing(false);
    setCameraOpen(true);
  };

  const pickFromGallery = async () => {
    setDenied(null);
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setDenied('gallery');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 1,
    });
    const asset = result.canceled ? undefined : result.assets[0];
    if (asset) await send({ uri: asset.uri, width: asset.width, height: asset.height });
  };

  const removePhoto = async () => {
    setBusy(true);
    try {
      await deleteAvatar();
      await updateUser({ avatarUrl: null });
      setChoosing(false);
      toast.show(t('photo.removed'), 'success');
    } catch (error) {
      toast.show(t(photoErrorKey(error)), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button
        label={t('photo.change')}
        variant="secondary"
        arrow={false}
        icon="camera"
        loading={busy && !choosing}
        onPress={openSheet}
      />

      <Sheet
        visible={choosing}
        onClose={() => (busy ? undefined : setChoosing(false))}
        title={t('photo.sheetTitle')}
        closeLabel={t('buttons.close')}
      >
        <View style={{ gap: spacing.md }}>
          {denied ? (
            <View style={{ gap: spacing.sm }} accessibilityLiveRegion="polite">
              <Text style={[typography.body, { color: colors.text }]}>
                {t(denied === 'camera' ? 'photo.cameraDenied' : 'photo.galleryDenied')}
              </Text>
              <Button
                label={t('photo.openSettings')}
                variant="ghost"
                arrow={false}
                onPress={() => void Linking.openSettings()}
              />
            </View>
          ) : null}
          <Button
            label={t('photo.takePhoto')}
            icon="camera"
            arrow={false}
            disabled={busy}
            onPress={takePhoto}
          />
          <Button
            label={t('photo.pickGallery')}
            variant="secondary"
            icon="image"
            arrow={false}
            loading={busy}
            accessibilityLabel={busy ? t('photo.sending') : undefined}
            onPress={pickFromGallery}
          />
          {hasPhoto ? (
            <Button
              label={t('photo.remove')}
              variant="ghost"
              icon="trash-2"
              arrow={false}
              disabled={busy}
              onPress={removePhoto}
            />
          ) : null}
        </View>
      </Sheet>

      <FaceCamera
        visible={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onPicture={(picture) => {
          setCameraOpen(false);
          void send(picture);
        }}
      />
    </>
  );
}
