import { useWindowDimensions, View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';

import { formatRating } from './format';
import { GREATER_TUNIS_REGION, type MapMarker } from './map';
import type { ScreenStrings } from './screen-strings';
import type { AppLocale } from '@/lib/locale';
import { useTheme } from '@/lib/theme';

// The map of the search: one marker per provider, starting on Greater Tunis. The markers are the
// providers of the list (see toMarkers), so the map and the list always agree.
export function ProviderMap({
  markers,
  locale,
  text,
}: Readonly<{ markers: readonly MapMarker[]; locale: AppLocale; text: ScreenStrings }>) {
  const { colors, radius, isDark } = useTheme();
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
            title={marker.name}
            description={
              marker.ratingCount > 0
                ? text.map.rating
                    .replace('{rating}', formatRating(marker.ratingAvg, locale))
                    .replace('{n}', String(marker.ratingCount))
                : text.map.noReviews
            }
            pinColor={colors.accent}
          />
        ))}
      </MapView>
    </View>
  );
}
