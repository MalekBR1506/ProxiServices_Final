import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { filledStars, RATINGS, ratingLabel, starLabel } from '@/lib/review';
import { minTouchTarget, useTheme } from '@/lib/theme';

type StarRatingProps = Readonly<{
  // 0 to 5. 0 means nothing is chosen yet; a read-only rating can be an average such as 4.3.
  value: number;
  // With onChange the stars are buttons, without it the rating is only shown.
  onChange?: (rating: number) => void;
  // Smaller stars, for a read-only rating inside a card.
  compact?: boolean;
}>;

// The five stars of a rating, editable or read-only. A filled or an outlined star, so the rating is not
// shown by the colour alone.
export function StarRating({ value, onChange, compact = false }: StarRatingProps) {
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();
  const filled = filledStars(value);

  const star = (rating: number, size: number) => (
    <MaterialIcons
      name={rating <= filled ? 'star' : 'star-border'}
      size={size}
      color={rating <= filled ? colors.accentText : colors.textMuted}
    />
  );

  if (!onChange) {
    // Read as one image: "Note 4 sur 5".
    return (
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={ratingLabel(value, t)}
        style={{ flexDirection: 'row', alignSelf: 'flex-start', gap: spacing.xs }}
      >
        {RATINGS.map((rating) => (
          <View key={rating}>{star(rating, compact ? spacing.lg : spacing.xl)}</View>
        ))}
      </View>
    );
  }

  return (
    <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: spacing.sm }}>
      {RATINGS.map((rating) => (
        <Pressable
          key={rating}
          accessibilityRole="radio"
          accessibilityLabel={starLabel(rating, t)}
          accessibilityState={{ selected: value === rating, checked: value === rating }}
          onPress={() => onChange(rating)}
          style={{
            width: minTouchTarget,
            height: minTouchTarget,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {star(rating, spacing.xxl)}
        </Pressable>
      ))}
    </View>
  );
}
