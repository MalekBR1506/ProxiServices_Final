import Feather from '@expo/vector-icons/Feather';
import { CameraView, type CameraType } from 'expo-camera';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/lib/theme';

export type Picture = { uri: string; width: number; height: number };

// Full-screen camera for the profile photo: the front camera, an oval face frame in the middle with
// "Placez votre visage dans le cadre", a shutter, a close button and a switch of camera. The frame only
// guides: nothing checks that there is a face. The permission is asked before it opens
// (ChangePhotoButton), so this screen only opens when the camera is allowed.
// With `frame={false}` it is a plain camera (no oval, no hint), for the photos of a job; it then opens
// on `initialFacing` (the back camera for a job).
export function FaceCamera({
  visible,
  onClose,
  onPicture,
  frame = true,
  initialFacing = 'front',
}: Readonly<{
  visible: boolean;
  onClose: () => void;
  onPicture: (picture: Picture) => void;
  frame?: boolean;
  initialFacing?: CameraType;
}>) {
  const { t } = useTranslation();
  const { camera, typography, spacing } = useTheme();
  const insets = useSafeAreaInsets();
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const cameraRef = useRef<CameraView>(null);
  const [facing, setFacing] = useState<CameraType>(initialFacing);
  const [ready, setReady] = useState(false);
  const [taking, setTaking] = useState(false);

  const frameWidth = Math.min(screenWidth * camera.frameWidthRatio, camera.frameMaxWidth);
  const frameHeight = frameWidth * camera.frameAspect;
  // The dim mask is one big border around the frame: as thick as the screen, so it covers it all.
  const maskBorder = Math.max(screenWidth, screenHeight);

  const close = () => {
    setReady(false);
    onClose();
  };

  const take = async () => {
    if (!ready || taking || !cameraRef.current) return;
    setTaking(true);
    try {
      const photo = await cameraRef.current.takePictureAsync({ quality: 1, shutterSound: false });
      if (photo) {
        setReady(false);
        onPicture({ uri: photo.uri, width: photo.width, height: photo.height });
      }
    } catch {
      // The picture failed (the camera was closed at that moment): the user can press again.
    } finally {
      setTaking(false);
    }
  };

  const controlStyle = {
    width: camera.controlSize,
    height: camera.controlSize,
    borderRadius: camera.controlSize / 2,
    backgroundColor: camera.controlBackground,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      statusBarTranslucent
      onRequestClose={close}
    >
      <View
        style={{ flex: 1, backgroundColor: camera.background }}
        accessibilityViewIsModal
        accessibilityLabel={t('photo.cameraTitle')}
      >
        {visible ? (
          <CameraView
            ref={cameraRef}
            style={StyleSheet.absoluteFill}
            facing={facing}
            mirror={facing === 'front'}
            onCameraReady={() => setReady(true)}
          />
        ) : null}

        {/* The dim mask with an oval hole, and the white frame on the hole. */}
        {frame ? (
          <View
            pointerEvents="none"
            style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}
          >
            <View
              style={{
                width: frameWidth + maskBorder * 2,
                height: frameHeight + maskBorder * 2,
                borderWidth: maskBorder,
                borderColor: camera.mask,
                borderRadius: frameWidth / 2 + maskBorder,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <View
                style={{
                  width: frameWidth,
                  height: frameHeight,
                  borderRadius: frameWidth / 2,
                  borderWidth: camera.frameBorder,
                  borderColor: camera.onCamera,
                }}
              />
            </View>
          </View>
        ) : null}

        {frame ? (
          <View
            style={{
              position: 'absolute',
              top: insets.top + spacing.xl,
              start: spacing.lg,
              end: spacing.lg,
            }}
            accessibilityLiveRegion="polite"
          >
            <Text
              accessibilityRole="header"
              style={[typography.heading, { color: camera.onCamera, textAlign: 'center' }]}
            >
              {t('photo.frameHint')}
            </Text>
          </View>
        ) : null}

        <View
          style={{
            position: 'absolute',
            bottom: insets.bottom + spacing.xl,
            start: spacing.lg,
            end: spacing.lg,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('buttons.close')}
            onPress={close}
            style={controlStyle}
          >
            <Feather name="x" size={camera.controlIconSize} color={camera.onCamera} />
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('photo.shutter')}
            accessibilityState={{ disabled: !ready || taking, busy: taking }}
            disabled={!ready || taking}
            onPress={take}
            style={{
              width: camera.shutterSize,
              height: camera.shutterSize,
              borderRadius: camera.shutterSize / 2,
              borderWidth: camera.shutterRing,
              borderColor: camera.onCamera,
              padding: camera.shutterGap,
              opacity: ready ? 1 : 0.5,
            }}
          >
            <View
              style={{
                flex: 1,
                borderRadius: camera.shutterSize / 2,
                backgroundColor: camera.onCamera,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {taking ? <ActivityIndicator color={camera.background} /> : null}
            </View>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('photo.switchCamera')}
            onPress={() => setFacing((current) => (current === 'front' ? 'back' : 'front'))}
            style={controlStyle}
          >
            <Feather name="refresh-cw" size={camera.controlIconSize} color={camera.onCamera} />
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}
