import { Image } from 'expo-image';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Text, View, useWindowDimensions } from 'react-native';

import type { PostPhoto } from '@/lib/portfolio';
import { useTheme } from '@/lib/theme';

// The photos of a post, one per page, swiped sideways, with "2 / 5" under them. One photo has no counter.
export function PostPhotos({ photos }: Readonly<{ photos: readonly PostPhoto[] }>) {
  const { t } = useTranslation();
  const { colors, typography, spacing, radius } = useTheme();
  const { width } = useWindowDimensions();
  const [index, setIndex] = useState(0);
  const size = width - spacing.page * 2;

  return (
    <View style={{ gap: spacing.sm }}>
      <FlatList
        data={photos}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        keyExtractor={(photo) => photo.id}
        testID="post-photos"
        onMomentumScrollEnd={(event) =>
          setIndex(Math.round(event.nativeEvent.contentOffset.x / Math.max(1, size)))
        }
        getItemLayout={(_data, i) => ({ length: size, offset: size * i, index: i })}
        style={{ width: size, borderRadius: radius.icon }}
        renderItem={({ item, index: i }) => (
          <Image
            source={{ uri: item.url }}
            contentFit="cover"
            transition={150}
            cachePolicy="memory-disk"
            accessibilityLabel={t('portfolio.photoOf', { n: i + 1, total: photos.length })}
            style={{ width: size, height: size, backgroundColor: colors.surfaceAlt }}
          />
        )}
      />
      {photos.length > 1 ? (
        <Text
          style={[typography.small, { color: colors.textMuted, textAlign: 'center' }]}
          accessibilityLiveRegion="polite"
        >
          {`${index + 1} / ${photos.length}`}
        </Text>
      ) : null}
    </View>
  );
}
