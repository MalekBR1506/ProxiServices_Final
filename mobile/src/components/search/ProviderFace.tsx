import { Image, type ImageSource } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Avatar, type AvatarSize } from '@/components/ui';
import { mediaUrl } from '@/lib/api';
import { useTheme } from '@/lib/theme';

// The photo area of a provider card (search row, editorial card): the face of the provider, filling
// the area. Without a photo, or when it can not be loaded, the trade photo stays behind and the
// initials (UI kit Avatar) are shown in the middle. Give it a `key` with the URL so a new photo is
// tried again after a failure. Decorative: the card itself has the accessibility label.
export function ProviderFace({
  name,
  avatarUrl,
  tradePhoto,
  initialsSize,
}: Readonly<{
  name: string;
  avatarUrl: string | null | undefined;
  tradePhoto: ImageSource | number | null;
  initialsSize: AvatarSize;
}>) {
  const { search } = useTheme();
  const [failed, setFailed] = useState(false);

  if (avatarUrl && !failed) {
    return (
      <Image
        source={{ uri: mediaUrl(avatarUrl) ?? undefined }}
        contentFit="cover"
        transition={search.row.imageFade}
        cachePolicy="memory-disk"
        accessible={false}
        accessibilityIgnoresInvertColors
        onError={() => setFailed(true)}
        style={StyleSheet.absoluteFill}
      />
    );
  }

  return (
    <View
      style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      {tradePhoto ? (
        <Image
          source={tradePhoto}
          contentFit="cover"
          transition={search.row.imageFade}
          cachePolicy="memory-disk"
          accessible={false}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
      <Avatar name={name} size={initialsSize} />
    </View>
  );
}
