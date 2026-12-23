import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, View, useWindowDimensions } from 'react-native';

import { postSharePath, type Post } from '@/lib/portfolio';
import { useTheme } from '@/lib/theme';

const COLUMNS = 3;

// The "Réalisations" of a provider as a grid of 3 square photos (the cover of each post). A tap opens the
// post. The tile says its number and its likes to screen readers, not only the picture.
export function PostGrid({ posts }: Readonly<{ posts: readonly Post[] }>) {
  const router = useRouter();
  const { t } = useTranslation();
  const { colors, spacing, radius } = useTheme();
  const { width } = useWindowDimensions();
  const gap = spacing.xs;
  const size = Math.floor((width - spacing.page * 2 - gap * (COLUMNS - 1)) / COLUMNS);

  return (
    <View testID="portfolio-grid" style={{ flexDirection: 'row', flexWrap: 'wrap', gap }}>
      {posts.map((post, index) => (
        <Pressable
          key={post.id}
          accessibilityRole="button"
          accessibilityLabel={t('portfolio.tile', { n: index + 1, likes: post.likeCount })}
          onPress={() => router.push(postSharePath(post.id) as never)}
          testID={`portfolio-tile-${post.id}`}
          style={({ pressed }) => ({
            width: size,
            height: size,
            borderRadius: radius.thumbnail,
            overflow: 'hidden',
            backgroundColor: colors.surfaceAlt,
            opacity: pressed ? 0.85 : 1,
          })}
        >
          <Image
            source={{ uri: post.photos[0]?.url }}
            contentFit="cover"
            transition={150}
            cachePolicy="memory-disk"
            accessible={false}
            style={{ width: size, height: size }}
          />
        </Pressable>
      ))}
    </View>
  );
}
