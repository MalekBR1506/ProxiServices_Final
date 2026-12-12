import type { Colors } from '@/lib/theme';

// Dark style for the map, ready for when the map screen exists (react-native-maps `customMapStyle`,
// the Google Maps style format used on Android; Apple Maps on iPhone already follows the app's
// light / dark choice by itself). Built from the theme colours, so no colour is written twice.
// Light mode returns an empty list: the default map is used.

export type MapStyleRule = Readonly<{
  featureType?: string;
  elementType?: string;
  stylers: readonly Readonly<Record<string, string>>[];
}>;

export function getMapStyle(isDark: boolean, colors: Colors): readonly MapStyleRule[] {
  if (!isDark) return [];

  return [
    { elementType: 'geometry', stylers: [{ color: colors.surface }] },
    { elementType: 'labels.text.fill', stylers: [{ color: colors.textMuted }] },
    { elementType: 'labels.text.stroke', stylers: [{ color: colors.background }] },
    { featureType: 'administrative', elementType: 'geometry', stylers: [{ color: colors.line }] },
    { featureType: 'poi', stylers: [{ visibility: 'off' }] },
    { featureType: 'road', elementType: 'geometry', stylers: [{ color: colors.surfaceAlt }] },
    { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: colors.line }] },
    { featureType: 'road', elementType: 'labels.text.fill', stylers: [{ color: colors.text }] },
    { featureType: 'transit', stylers: [{ visibility: 'off' }] },
    { featureType: 'water', elementType: 'geometry', stylers: [{ color: colors.primaryDeep }] },
    {
      featureType: 'water',
      elementType: 'labels.text.fill',
      stylers: [{ color: colors.textMuted }],
    },
  ];
}
