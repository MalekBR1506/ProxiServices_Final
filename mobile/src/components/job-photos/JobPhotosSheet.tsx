import Feather from '@expo/vector-icons/Feather';
import { useCameraPermissions } from 'expo-camera';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Pressable, Text, View } from 'react-native';

import { FaceCamera, type Picture } from '@/components/account/FaceCamera';
import { Badge, Button, SegmentedControl, Sheet, useToast } from '@/components/ui';
import { mediaUrl } from '@/lib/api';
import {
  deleteJobPhoto,
  jobPhotoErrorKey,
  kindLabelKey,
  MAX_JOB_PHOTOS,
  photosLeft,
  uploadJobPhoto,
  type JobPhoto,
  type JobPhotoKind,
} from '@/lib/job-photos';
import { prepareJobPhoto } from '@/lib/photo-prepare';
import { minTouchTarget, useTheme } from '@/lib/theme';

type Denied = 'camera' | 'gallery' | null;

// The optional step after "Terminer" on the Demandes tab: "Ajouter des photos du travail ?". The job
// is already COMPLETED when it opens, so closing it ("Passer") never blocks the finish. The provider
// picks "Avant" or "Après", then takes a photo (the R20 camera, without the face frame, back camera)
// or picks up to the photos left from the gallery. Each photo is made smaller and compressed
// (lib/photo-prepare.ts), then sent at once (POST /api/bookings/{id}/photos); a sent photo can be
// removed again. 3 photos at most. They stay private: the text says so.
export function JobPhotosSheet({
  bookingId,
  onClose,
}: Readonly<{ bookingId: string | null; onClose: () => void }>) {
  const { t } = useTranslation();
  const { colors, typography, spacing, radius, avatar } = useTheme();
  const toast = useToast();
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const [photos, setPhotos] = useState<JobPhoto[]>([]);
  const [kind, setKind] = useState<JobPhotoKind>('AFTER');
  const [cameraOpen, setCameraOpen] = useState(false);
  const [denied, setDenied] = useState<Denied>(null);
  const [busy, setBusy] = useState(false);

  const left = photosLeft(photos.length);

  const close = () => {
    if (busy) return;
    setPhotos([]);
    setDenied(null);
    setKind('AFTER');
    onClose();
  };

  // Sends the pictures one after the other; stops at the first error (the message says why).
  const send = async (pictures: readonly Picture[]) => {
    if (bookingId === null) return;
    setBusy(true);
    try {
      for (const picture of pictures.slice(0, left)) {
        const photo = await uploadJobPhoto(bookingId, await prepareJobPhoto(picture), kind);
        setPhotos((current) => [...current, photo]);
      }
      toast.show(t('jobPhotos.saved'), 'success');
    } catch (error) {
      toast.show(t(jobPhotoErrorKey(error)), 'error');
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
      allowsMultipleSelection: left > 1,
      selectionLimit: left,
      quality: 1,
    });
    if (result.canceled) return;
    await send(
      result.assets.map((asset) => ({ uri: asset.uri, width: asset.width, height: asset.height })),
    );
  };

  const remove = async (photo: JobPhoto) => {
    if (bookingId === null) return;
    setBusy(true);
    try {
      await deleteJobPhoto(bookingId, photo.id);
      setPhotos((current) => current.filter((item) => item.id !== photo.id));
    } catch (error) {
      toast.show(t(jobPhotoErrorKey(error)), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Sheet
        visible={bookingId !== null && !cameraOpen}
        onClose={close}
        title={t('jobPhotos.stepTitle')}
        closeLabel={t('buttons.close')}
      >
        <View style={{ gap: spacing.md }} testID="job-photos-sheet">
          <Text style={[typography.body, { color: colors.textMuted }]}>
            {t('jobPhotos.stepText', { max: MAX_JOB_PHOTOS })}
          </Text>

          {photos.length > 0 ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
              {photos.map((photo) => (
                <View key={photo.id} style={{ gap: spacing.xs, alignItems: 'center' }}>
                  <Image
                    source={{ uri: mediaUrl(photo.url) ?? undefined }}
                    contentFit="cover"
                    accessibilityLabel={t('jobPhotos.photoLabel', {
                      kind: t(kindLabelKey(photo.kind)),
                    })}
                    style={{
                      width: avatar.sizes.xl,
                      height: avatar.sizes.xl,
                      borderRadius: radius.thumbnail,
                      backgroundColor: colors.surfaceAlt,
                    }}
                  />
                  <Badge variant="neutral" label={t(kindLabelKey(photo.kind))} />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('jobPhotos.remove', {
                      kind: t(kindLabelKey(photo.kind)),
                    })}
                    disabled={busy}
                    onPress={() => void remove(photo)}
                    style={{
                      minWidth: minTouchTarget,
                      minHeight: minTouchTarget,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Feather name="trash-2" size={spacing.lg + spacing.xs} color={colors.error} />
                  </Pressable>
                </View>
              ))}
            </View>
          ) : null}

          <Text
            style={[typography.small, { color: colors.textMuted }]}
            accessibilityLiveRegion="polite"
          >
            {t('jobPhotos.count', { done: photos.length, max: MAX_JOB_PHOTOS })}
          </Text>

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

          {left > 0 ? (
            <>
              <SegmentedControl
                accessibilityLabel={t('jobPhotos.kindLabel')}
                options={[
                  { value: 'BEFORE', label: t('jobPhotos.before') },
                  { value: 'AFTER', label: t('jobPhotos.after') },
                ]}
                value={kind}
                onChange={setKind}
              />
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
            </>
          ) : null}

          <Button
            label={photos.length === 0 ? t('jobPhotos.skip') : t('jobPhotos.done')}
            variant="ghost"
            arrow={false}
            disabled={busy}
            onPress={close}
          />
        </View>
      </Sheet>

      <FaceCamera
        visible={cameraOpen}
        frame={false}
        initialFacing="back"
        onClose={() => setCameraOpen(false)}
        onPicture={(picture) => {
          setCameraOpen(false);
          void send([picture]);
        }}
      />
    </>
  );
}
