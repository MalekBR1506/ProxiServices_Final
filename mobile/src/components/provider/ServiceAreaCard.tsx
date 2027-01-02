import Feather from '@expo/vector-icons/Feather';
import { Text, View } from 'react-native';
import MapView, { Circle, Polygon } from 'react-native-maps';

import { useAppLocale } from '@/lib/locale';
import { useTheme, withAlpha } from '@/lib/theme';

import {
  publicArea,
  regionForArea,
  serviceAreaTexts,
  toCoordinates,
  type ServiceArea,
} from './service-area';

// The zone a provider works in, on its public page (R15). The server already rounds the centre and the
// corners to about 1 km; they are rounded again here, and the card says the zone is approximate. The
// small map can not be moved: it only shows the zone. Screen readers get one sentence instead.
export function ServiceAreaCard({ area }: Readonly<{ area: ServiceArea }>) {
  const { colors, typography, spacing, radius, isDark } = useTheme();
  const locale = useAppLocale();
  const texts = serviceAreaTexts(locale);
  const shown = publicArea(area);
  const summary =
    shown.type === 'circle' ? texts.circleSummary(shown.radiusKm) : texts.polygonSummary;

  return (
    <View style={{ gap: spacing.sm }}>
      <Text accessibilityRole="header" style={[typography.heading, { color: colors.text }]}>
        {texts.publicTitle}
      </Text>
      <View
        accessible
        accessibilityLabel={texts.publicMapLabel(summary)}
        style={{
          height: 180,
          borderRadius: radius.categoryCard,
          overflow: 'hidden',
          backgroundColor: colors.surfaceAlt,
        }}
      >
        <MapView
          style={{ flex: 1 }}
          pointerEvents="none"
          scrollEnabled={false}
          zoomEnabled={false}
          pitchEnabled={false}
          rotateEnabled={false}
          toolbarEnabled={false}
          initialRegion={regionForArea(shown)}
          userInterfaceStyle={isDark ? 'dark' : 'light'}
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
        >
          {shown.type === 'circle' ? (
            <Circle
              center={toCoordinates(shown.center)}
              radius={shown.radiusKm * 1000}
              strokeColor={colors.primary}
              strokeWidth={2}
              fillColor={withAlpha(colors.primary, 0.15)}
            />
          ) : (
            <Polygon
              coordinates={shown.coordinates[0].map(toCoordinates)}
              strokeColor={colors.primary}
              strokeWidth={2}
              fillColor={withAlpha(colors.primary, 0.15)}
            />
          )}
        </MapView>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
        <Feather name="info" size={14} color={colors.textMuted} />
        <Text style={[typography.small, { color: colors.textMuted, flex: 1 }]}>
          {`${texts.publicApproximate} · ${summary}`}
        </Text>
      </View>
    </View>
  );
}
