import Feather from '@expo/vector-icons/Feather';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import MapView, { Callout, Circle, Marker } from 'react-native-maps';

import type { AppLocale } from '@/lib/locale';
import { minTouchTarget, useTheme, withAlpha } from '@/lib/theme';

import type { Point } from './filters';
import {
  cameraIsTilted,
  clusterMarkers,
  GREATER_TUNIS_REGION,
  isTilted,
  nextPitch,
  radiusCircle,
  ratingText,
  regionAround,
  regionForCluster,
  shouldFitRadius,
  stillWaitingForPosition,
  type MapMarker,
  type MapRegion,
  type RadiusView,
} from './map';
import type { ScreenStrings } from './screen-strings';
import type { PositionStatus } from './useUserPosition';

const TILT_ANIMATION_MS = 500;

// The map of the search (it fills the place it is given): one marker per provider, starting on Greater Tunis. The markers are the
// providers of the list (see toMarkers), so the map and the list always agree. Tapping a marker opens a
// callout with the name, the rating and "Voir le profil"; tapping the callout opens /provider/[id].
export function ProviderMap({
  markers,
  locale,
  text,
  position,
  radiusKm,
  pin,
  onPickPoint,
  onOpenProvider,
}: Readonly<{
  markers: readonly MapMarker[];
  locale: AppLocale;
  text: ScreenStrings;
  // The position of the phone (useUserPosition): "Près de moi" asks it and centres the map on it.
  position: Readonly<{ status: PositionStatus; point: Point | null; request: () => Promise<void> }>;
  // The radius filter in km (or null): a circle of this radius is drawn around the position.
  radiusKm: number | null;
  // The pin of the search (R26): the place the client chose with a long press, or null.
  pin: Point | null;
  // A long press on the map: the new place of the search.
  onPickPoint: (point: Point) => void;
  onOpenProvider: (id: string) => void;
}>) {
  const { t } = useTranslation();
  const { colors, typography, spacing, radius, isDark } = useTheme();
  const mapRef = useRef<MapView>(null);
  // The button was tapped while there was no position: the map moves when the position arrives.
  const waiting = useRef(false);
  const { point } = position;

  // A refused permission or a position that can not be read: stop waiting, so the map does not jump
  // to a position that arrives later without a tap.
  useEffect(() => {
    waiting.current = stillWaitingForPosition(waiting.current, position.status);
  }, [position.status]);

  useEffect(() => {
    if (!waiting.current || point === null) return;
    waiting.current = false;
    mapRef.current?.animateToRegion(regionAround(point), 500);
  }, [point]);

  // A new radius (or the first position with a radius): the map shows the whole circle. A refreshed
  // position with the same radius does not move the map again.
  const radiusView = useRef<RadiusView>({ radiusKm: null, hasPoint: false });
  useEffect(() => {
    const next: RadiusView = { radiusKm, hasPoint: point !== null };
    const fit = shouldFitRadius(radiusView.current, next);
    radiusView.current = next;
    if (fit && point !== null) mapRef.current?.animateToRegion(regionAround(point, radiusKm), 500);
  }, [point, radiusKm]);

  // The circle of the distance is drawn around the pin, or around the phone without a pin.
  const circle = radiusCircle(pin ?? point, radiusKm);

  // The region on screen: the clusters are made for it, and again each time the map stops moving.
  const [region, setRegion] = useState<MapRegion>(GREATER_TUNIS_REGION);
  const items = clusterMarkers(markers, region);

  // 2D / 3D: the camera leans (pitch) or lies flat. The label of the button always follows the real
  // pitch of the camera (read from the map): after the button, after the user tilts the map with
  // two fingers, and after a move such as "Près de moi". Only the latest reading counts.
  const [tilted, setTilted] = useState(false);
  const tiltReads = useRef(0);
  const syncTilt = async () => {
    const map = mapRef.current;
    if (map === null) return;
    tiltReads.current += 1;
    const read = tiltReads.current;
    try {
      const camera = await map.getCamera();
      if (read === tiltReads.current) setTilted(cameraIsTilted(camera));
    } catch {
      // The map is gone or can not answer: the label keeps its last value.
    }
  };
  // The camera of the map is read first, so the centre, the zoom and the heading stay as they are.
  const toggleTilt = async () => {
    const map = mapRef.current;
    if (map === null) return;
    const camera = await map.getCamera();
    const pitch = nextPitch(camera.pitch);
    setTilted(isTilted(pitch));
    map.animateCamera({ ...camera, pitch }, { duration: TILT_ANIMATION_MS });
    // When the animation is over, check what the map really did.
    setTimeout(() => void syncTilt(), TILT_ANIMATION_MS + 150);
  };

  const nearMe = () => {
    if (point === null) waiting.current = true;
    else mapRef.current?.animateToRegion(regionAround(point), 500);
    void position.request();
  };
  const locating = position.status === 'loading';

  return (
    <View
      style={{
        flex: 1,
        borderRadius: radius.categoryCard,
        overflow: 'hidden',
        backgroundColor: colors.surfaceAlt,
      }}
    >
      <MapView
        ref={mapRef}
        style={{ flex: 1 }}
        showsUserLocation={position.status === 'ready'}
        showsMyLocationButton={false}
        onLongPress={(event) =>
          onPickPoint({
            lat: event.nativeEvent.coordinate.latitude,
            lng: event.nativeEvent.coordinate.longitude,
          })
        }
        onRegionChangeComplete={(next) => {
          setRegion(next);
          void syncTilt();
        }}
        accessibilityLabel={text.map.label}
        initialRegion={GREATER_TUNIS_REGION}
        userInterfaceStyle={isDark ? 'dark' : 'light'}
      >
        {circle === null ? null : (
          <Circle
            center={circle.center}
            radius={circle.radiusMeters}
            strokeColor={colors.accent}
            strokeWidth={2}
            fillColor={withAlpha(colors.accent, 0.12)}
          />
        )}
        {pin === null ? null : (
          <Marker
            coordinate={{ latitude: pin.lat, longitude: pin.lng }}
            pinColor={colors.primary}
            accessibilityLabel={text.location.pinLabel}
          />
        )}
        {items.map((item) =>
          item.kind === 'cluster' ? (
            <Marker
              key={item.id}
              coordinate={{ latitude: item.latitude, longitude: item.longitude }}
              anchor={{ x: 0.5, y: 0.5 }}
              accessibilityLabel={text.map.cluster.replace('{n}', String(item.count))}
              onPress={() => mapRef.current?.animateToRegion(regionForCluster(item, region), 400)}
            >
              <View
                style={{
                  width: minTouchTarget,
                  height: minTouchTarget,
                  borderRadius: radius.full,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: colors.accent,
                  borderWidth: 3,
                  borderColor: colors.surface,
                }}
              >
                <Text style={[typography.bodyStrong, { color: colors.onAccent }]}>
                  {item.count}
                </Text>
              </View>
            </Marker>
          ) : (
            <ProviderMarker
              key={item.id}
              marker={item.marker}
              locale={locale}
              text={text}
              onOpenProvider={onOpenProvider}
            />
          ),
        )}
      </MapView>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={text.map.nearMe}
        accessibilityState={{ busy: locating }}
        onPress={nearMe}
        style={{
          position: 'absolute',
          top: spacing.md,
          end: spacing.md,
          minHeight: minTouchTarget,
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
          paddingHorizontal: spacing.lg,
          borderRadius: radius.full,
          backgroundColor: colors.surface,
          borderWidth: 1,
          borderColor: colors.line,
        }}
      >
        {locating ? (
          <ActivityIndicator color={colors.primary} />
        ) : (
          <Feather name="crosshair" size={20} color={colors.primary} />
        )}
        <Text style={[typography.small, { color: colors.text }]}>
          {locating ? text.map.nearMeLoading : text.map.nearMe}
        </Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={tilted ? text.map.tiltTo2d : text.map.tiltTo3d}
        accessibilityState={{ selected: tilted }}
        onPress={() => void toggleTilt()}
        style={{
          position: 'absolute',
          top: spacing.md + minTouchTarget + spacing.sm,
          end: spacing.md,
          minWidth: minTouchTarget,
          minHeight: minTouchTarget,
          alignItems: 'center',
          justifyContent: 'center',
          paddingHorizontal: spacing.lg,
          borderRadius: radius.full,
          backgroundColor: tilted ? colors.primary : colors.surface,
          borderWidth: 1,
          borderColor: colors.line,
        }}
      >
        <Text style={[typography.small, { color: tilted ? colors.onPrimary : colors.text }]}>
          {tilted ? t('searchMap.view2d') : t('searchMap.view3d')}
        </Text>
      </Pressable>
    </View>
  );
}

// A provider: the pin and its callout.
function ProviderMarker({
  marker,
  locale,
  text,
  onOpenProvider,
}: Readonly<{
  marker: MapMarker;
  locale: AppLocale;
  text: ScreenStrings;
  onOpenProvider: (id: string) => void;
}>) {
  const { colors, typography, spacing, radius } = useTheme();
  return (
    <Marker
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
  );
}
