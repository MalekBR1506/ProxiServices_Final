import Feather from '@expo/vector-icons/Feather';
import { useTranslation } from 'react-i18next';
import { Pressable, Text } from 'react-native';

import { minTouchTarget, useTheme } from '@/lib/theme';

// The heart under a post: filled when the reader liked it, with the count. The state is said by the
// icon (filled / outline) and the label, not by colour alone.
export function LikeButton({
  liked,
  count,
  onPress,
}: Readonly<{ liked: boolean; count: number; onPress: () => void }>) {
  const { t } = useTranslation();
  const { colors, typography, spacing, radius } = useTheme();
  const color = liked ? colors.accentText : colors.text;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${liked ? t('portfolio.post.unlike') : t('portfolio.post.like')}, ${t('portfolio.post.likesLabel', { n: count })}`}
      accessibilityState={{ selected: liked }}
      onPress={onPress}
      testID="post-like"
      style={({ pressed }) => ({
        minHeight: minTouchTarget,
        minWidth: minTouchTarget,
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
        paddingHorizontal: spacing.md,
        borderRadius: radius.full,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Feather name="heart" size={22} color={color} />
      <Text style={[typography.bodyStrong, { color }]}>{count}</Text>
    </Pressable>
  );
}
