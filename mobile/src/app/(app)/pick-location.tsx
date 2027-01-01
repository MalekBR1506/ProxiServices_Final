import Feather from '@expo/vector-icons/Feather';
import * as Location from 'expo-location';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { I18nManager, Pressable, Text, View } from 'react-native';
import MapView, { Marker, type MapPressEvent } from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FormError } from '@/components/auth/FormError';
import {
  formatCoordinates,
  fromParams,
  locateFailureMessage,
  locateMe,
  locationStrings,
  regionFor,
  roundCoordinates,
  startingPoint,
  toParams,
  type Coordinates,
} from '@/components/provider/location';
import { Button } from '@/components/ui';
import { minTouchTarget, useTheme } from '@/lib/theme';

// "Choisir ma position": a map where the provider taps to move the pin, or uses "Ma position". The
// point goes back to the edit form (/profile-edit) as route params; the form saves it with the rest.
// It lives in (app)/ like every screen that is not a tab.
export default function PickLocationScreen() {
  const router = useRouter();
  const { colors, typography, spacing, radius, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ lat?: string; lng?: string; delegation?: string }>();
  const mapRef = useRef<MapView>(null);

  // The point already chosen or saved, if any (the form gives it).
  const [initialPoint] = useState(() => fromParams(params.lat, params.lng));
  const [initialStart] = useState(() => startingPoint(initialPoint, params.delegation || null));
  const [point, setPoint] = useState<Coordinates | null>(initialPoint);
  const [locating, setLocating] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/profile-edit'));

  // True once the user has placed the pin by hand: the more precise GPS position must not move it.
  const placedByHand = useRef(false);

  const choose = (next: Coordinates) => {
    placedByHand.current = true;
    setPoint(roundCoordinates(next));
    setMessage(null);
  };

  const onMapPress = (event: MapPressEvent) => choose(event.nativeEvent.coordinate);

  const findMyPosition = async () => {
    if (locating) return;
    setLocating(true);
    setMessage(null);
    placedByHand.current = false;
    // Same as the booking form: the first position stops the wait, the precise one moves the pin.
    const result = await locateMe(Location, {
      accuracy: Location.Accuracy.High,
      onRefine: (refined) => {
        if (placedByHand.current) return;
        setPoint(refined);
        mapRef.current?.animateToRegion(regionFor({ centre: refined, zoomed: true }), 400);
      },
    });
    setLocating(false);
    if (!result.ok) {
      setMessage(locateFailureMessage(result.reason));
      return;
    }
    if (placedByHand.current) return;
    setPoint(result.point);
    mapRef.current?.animateToRegion(regionFor({ centre: result.point, zoomed: true }), 400);
  };

  const confirm = () => {
    if (point === null) return;
    // dismissTo goes back to the edit form that is already open below this screen.
    router.dismissTo({ pathname: '/profile-edit', params: toParams(point) });
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background, paddingTop: insets.top }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
          paddingHorizontal: spacing.page,
          paddingBottom: spacing.md,
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={locationStrings.back}
          hitSlop={spacing.sm}
          onPress={goBack}
          style={{
            width: minTouchTarget,
            height: minTouchTarget,
            borderRadius: radius.full,
            alignItems: 'center',
            justifyContent: 'center',
            marginStart: -spacing.md,
          }}
        >
          <Feather
            name={I18nManager.isRTL ? 'chevron-right' : 'chevron-left'}
            size={24}
            color={colors.text}
          />
        </Pressable>
        <Text
          accessibilityRole="header"
          numberOfLines={2}
          style={[typography.title, { color: colors.text, flex: 1 }]}
        >
          {locationStrings.title}
        </Text>
      </View>

      <MapView
        ref={mapRef}
        style={{ flex: 1 }}
        accessibilityLabel={locationStrings.map}
        initialRegion={regionFor(initialStart)}
        userInterfaceStyle={isDark ? 'dark' : 'light'}
        onPress={onMapPress}
      >
        {point ? (
          <Marker
            coordinate={point}
            title={locationStrings.pin}
            draggable
            onDragEnd={(event) => choose(event.nativeEvent.coordinate)}
          />
        ) : null}
      </MapView>

      <View
        style={{
          gap: spacing.md,
          paddingHorizontal: spacing.page,
          paddingTop: spacing.lg,
          paddingBottom: Math.max(insets.bottom, spacing.lg),
        }}
      >
        <Text
          accessibilityLiveRegion="polite"
          style={[typography.small, { color: colors.textMuted }]}
        >
          {point ? `${locationStrings.chosen} : ${formatCoordinates(point)}` : locationStrings.hint}
        </Text>
        <FormError message={message ?? undefined} />
        <Button
          label={locating ? locationStrings.locating : locationStrings.myPosition}
          variant="secondary"
          icon="crosshair"
          loading={locating}
          onPress={findMyPosition}
        />
        <Button label={locationStrings.confirm} disabled={point === null} onPress={confirm} />
      </View>
    </View>
  );
}
