import Ionicons from '@expo/vector-icons/Ionicons';
import { useTranslation } from 'react-i18next';
import { Pressable } from 'react-native';

import { minTouchTarget, useTheme } from '@/lib/theme';

import { useFavourite } from './useFavourite';

// The heart of a provider: outline when it is not a favourite, filled when it is. Only a logged-in
// client sees it (nothing is drawn for a provider, an admin or a logged-out user). A tap changes it at
// once; if the server refuses it goes back and a short message shows (see useFavourite).
//  - `compact`: a 32 point round button with a larger touch area (a row of the search).
//  - `regular`: the 44 point button of the header of the provider page.
//  - `onPhoto`: a dark glass disc with a light heart, to sit on a photo (the editorial card).
export function FavouriteButton({
  providerId,
  name,
  size = 'compact',
  onPhoto = false,
}: Readonly<{
  providerId: string;
  // The name of the provider, for the screen reader label.
  name: string;
  size?: 'compact' | 'regular';
  onPhoto?: boolean;
}>) {
  const { t } = useTranslation();
  const { colors, search, home } = useTheme();
  const { visible, favourite, toggle } = useFavourite(providerId);
  if (!visible) return null;

  const diameter = size === 'regular' ? minTouchTarget : 32;
  const slop = Math.max(0, (minTouchTarget - diameter) / 2);
  const heartColor = favourite ? (onPhoto ? colors.accent : colors.accentText) : undefined;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t(favourite ? 'favourites.remove' : 'favourites.add', { name })}
      accessibilityState={{ selected: favourite }}
      hitSlop={{ top: slop, bottom: slop, left: slop, right: slop }}
      onPress={() => void toggle()}
      style={{
        width: diameter,
        height: diameter,
        borderRadius: diameter / 2,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: onPhoto ? search.editorial.chipBackground : colors.surface,
      }}
    >
      <Ionicons
        name={favourite ? 'heart' : 'heart-outline'}
        size={size === 'regular' ? 22 : 18}
        color={heartColor ?? (onPhoto ? home.onDark : colors.text)}
      />
    </Pressable>
  );
}
