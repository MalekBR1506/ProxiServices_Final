import { Text, useWindowDimensions, View } from 'react-native';
import MapView, { Callout, Marker } from 'react-native-maps';

import type { AppLocale } from '@/lib/locale';
import { useTheme } from '@/lib/theme';

import { GREATER_TUNIS_REGION, ratingText, type MapMarker } from './map';
import type { ScreenStrings } from './screen-strings';

// The map of the search: one marker per provider, starting on Greater Tunis. The markers are the
// providers of the list (see toMarkers), so the map and the list always agree. Tapping a marker opens a
// callout with the name, the rating and "Voir le profil"; tapping the callout opens /provider/[id].
export function ProviderMap({
  markers,
  locale,
  text,
  onOpenProvider,
}: Readonly<{
  markers: readonly MapMarker[];
  locale: AppLocale;
  text: ScreenStrings;
  onOpenProvider: (id: string) => void;
}>) {
  const { colors, typography, spacing, radius, isDark } = useTheme();
  const { height } = useWindowDimensions();

  return (
    <View
      style={{
        height: Math.round(height * 0.55),
        borderRadius: radius.categoryCard,
        overflow: 'hidden',
        backgroundColor: colors.surfaceAlt,
      }}
    >
      <MapView
        style={{ flex: 1 }}
        accessibilityLabel={text.map.label}
        initialRegion={GREATER_TUNIS_REGION}
        userInterfaceStyle={isDark ? 'dark' : 'light'}
      >
        {markers.map((marker) => (
          <Marker
            key={marker.id}
            coordinate={{ latitude: marker.latitude, longitude: marker.longitude }}
            pinColor={colors.accent}
          >
            {/* The whole callout is the button: a touchable inside a callout does not get touches on
                Android. `tooltip` draws no bubble, so the card below uses the colours of the theme. */}
            <Callout
              tooltip
              onPress={() => onOpenProvider(marker.id)}
              accessibilityLabel={text.map.openProfile.replace('{name}', marker.name)}
            >
              <View
                style={{
                  minWidth: 200,
                  maxWidth: 260,
                  gap: spacing.xs,
                  padding: spacing.md,
                  borderRadius: radius.thumbnail,
                  backgroundColor: colors.surface,
                  borderWidth: 1,
                  borderColor: colors.line,
                }}
              >
                <Text numberOfLines={2} style={[typography.bodyStrong, { color: colors.text }]}>
                  {marker.name}
                </Text>
                <Text style={[typography.small, { color: colors.textMuted }]}>
                  {ratingText(marker, locale, text)}
                </Text>
                <View
                  style={{
                    marginTop: spacing.xs,
                    minHeight: 44,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderRadius: radius.full,
                    backgroundColor: colors.primary,
                    paddingHorizontal: spacing.lg,
                  }}
                >
                  <Text style={[typography.small, { color: colors.onPrimary }]}>
                    {text.map.viewProfile}
                  </Text>
                </View>
              </View>
            </Callout>
          </Marker>
        ))}
      </MapView>
    </View>
  );
}
