import Feather from '@expo/vector-icons/Feather';
import { Text, View } from 'react-native';

import { useTheme } from '@/lib/theme';

import type { ScreenStrings } from './screen-strings';

// No map library is installed yet, so the "Carte" view says it is coming instead of faking a map.
export function MapPlaceholder({ text }: Readonly<{ text: ScreenStrings }>) {
  const { colors, typography, radius, search } = useTheme();
  const { screen } = search;

  return (
    <View
      accessible
      accessibilityLabel={`${text.mapTitle}. ${text.mapText}`}
      style={{
        height: screen.placeholderHeight,
        alignItems: 'center',
        justifyContent: 'center',
        gap: screen.messageGap,
        padding: screen.messagePadding,
        borderRadius: radius.categoryCard,
        backgroundColor: colors.surfaceAlt,
      }}
    >
      <Feather name="map" size={screen.iconSize * 2} color={colors.textMuted} />
      <Text style={[typography.heading, { color: colors.text, textAlign: 'center' }]}>
        {text.mapTitle}
      </Text>
      <Text style={[typography.body, { color: colors.textMuted, textAlign: 'center' }]}>
        {text.mapText}
      </Text>
    </View>
  );
}
