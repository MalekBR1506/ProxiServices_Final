import Feather from '@expo/vector-icons/Feather';
import { useRouter } from 'expo-router';
import { Text, View } from 'react-native';

import { PressableCard } from '@/components/ui';
import { useTheme } from '@/lib/theme';

import { favouritesListStrings } from './list';

// The "Mes favoris" row of the client Profil tab: a heart and the label in a PressableCard (chevron at
// the end, press state, button role). It opens the screen app/(app)/favourites.tsx. Only the client tab
// shows it.
export function FavouritesRow() {
  const router = useRouter();
  const { colors, typography, spacing } = useTheme();

  return (
    <PressableCard
      size="sm"
      onPress={() => router.push('/favourites')}
      accessibilityLabel={favouritesListStrings.row}
      testID="favourites-row"
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <Feather name="heart" size={22} color={colors.text} />
        <Text style={[typography.bodyStrong, { color: colors.text, flex: 1 }]}>
          {favouritesListStrings.row}
        </Text>
      </View>
    </PressableCard>
  );
}
