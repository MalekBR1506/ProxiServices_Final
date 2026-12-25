import Feather from '@expo/vector-icons/Feather';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';
import MapView, { Circle, Marker } from 'react-native-maps';

import { FormError } from '@/components/auth/FormError';
import { Button } from '@/components/ui';
import { minTouchTarget, useTheme } from '@/lib/theme';

import { GREATER_TUNIS, regionFor } from '../provider/location';
import { RadiusSlider } from './RadiusSlider';
import {
  QUERY_MAX,
  placeText,
  radiusMeters,
  regionForRadius,
  withAlpha,
  type PickedPlace,
} from './picker';
import { useMapPicker } from './useMapPicker';

const LOCATE_KEYS = {
  denied: 'mapPicker.denied',
  blocked: 'mapPicker.blocked',
  failed: 'mapPicker.failed',
} as const;

// Choose a place: search by name (suggestions from GET /api/geo/search), touch the map or move the
// pin, or use "Ma position". With `radiusKm` and `onRadiusChange` it also shows a radius from 1 to
// 50 km as a circle around the pin. The parent owns the chosen place (`value`, `onChange`).
// The parent screen is the one that avoids the keyboard (a Screen or a KeyboardAvoidingView).
export function MapPicker({
  value,
  onChange,
  radiusKm,
  onRadiusChange,
  mapHeight = 280,
}: Readonly<{
  value: PickedPlace | null;
  onChange: (place: PickedPlace) => void;
  radiusKm?: number;
  onRadiusChange?: (km: number) => void;
  mapHeight?: number;
}>) {
  const { t } = useTranslation();
  const { colors, typography, spacing, radius, isDark } = useTheme();
  const showRadius = radiusKm !== undefined && onRadiusChange !== undefined;
  const mapRef = useRef<MapView>(null);
  const picker = useMapPicker({
    mapRef,
    value,
    onChange,
    radiusKm: showRadius ? radiusKm : undefined,
  });

  const start = {
    centre: value ?? GREATER_TUNIS,
    zoomed: value !== null,
  };
  const initialRegion =
    showRadius && value !== null ? regionForRadius(value, radiusKm) : regionFor(start);

  return (
    <View style={{ gap: spacing.md }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
          minHeight: minTouchTarget,
          paddingHorizontal: spacing.md,
          borderRadius: radius.input,
          borderWidth: 1,
          borderColor: colors.line,
          backgroundColor: colors.surface,
        }}
      >
        <Feather name="search" size={20} color={colors.textMuted} />
        <TextInput
          value={picker.query}
          onChangeText={picker.changeQuery}
          placeholder={t('mapPicker.searchPlaceholder')}
          placeholderTextColor={colors.textMuted}
          accessibilityLabel={t('mapPicker.searchLabel')}
          maxLength={QUERY_MAX}
          returnKeyType="search"
          autoCorrect={false}
          style={[
            typography.body,
            { flex: 1, color: colors.text, paddingVertical: 0, textAlign: 'auto' },
          ]}
        />
        {picker.query === '' ? null : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('mapPicker.clear')}
            onPress={picker.clearQuery}
            style={{
              width: minTouchTarget,
              height: minTouchTarget,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Feather name="x" size={20} color={colors.textMuted} />
          </Pressable>
        )}
      </View>

      {picker.open ? (
        <View
          accessibilityLabel={t('mapPicker.suggestions')}
          style={{
            borderRadius: radius.input,
            borderWidth: 1,
            borderColor: colors.line,
            backgroundColor: colors.surface,
            overflow: 'hidden',
          }}
        >
          {picker.searching ? (
            <View
              accessible
              accessibilityLabel={t('mapPicker.searching')}
              style={{ minHeight: minTouchTarget, alignItems: 'center', justifyContent: 'center' }}
            >
              <ActivityIndicator color={colors.primary} />
            </View>
          ) : null}
          {picker.failed ? (
            <View style={{ padding: spacing.md, gap: spacing.sm }}>
              <FormError message={t('mapPicker.searchFailed')} />
              <Button label={t('buttons.retry')} variant="secondary" onPress={picker.retry} />
            </View>
          ) : null}
          {picker.empty ? (
            <Text style={[typography.small, { color: colors.textMuted, padding: spacing.md }]}>
              {t('mapPicker.noResults')}
            </Text>
          ) : null}
          {picker.results.map((result, index) => (
            <Pressable
              key={`${result.latitude},${result.longitude},${index}`}
              accessibilityRole="button"
              accessibilityLabel={result.label}
              onPress={() => picker.choose(result)}
              style={{
                minHeight: minTouchTarget,
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.sm,
                paddingHorizontal: spacing.md,
                paddingVertical: spacing.sm,
                borderTopWidth: index === 0 ? 0 : 1,
                borderTopColor: colors.line,
              }}
            >
              <Feather name="map-pin" size={18} color={colors.textMuted} />
              <Text
                numberOfLines={2}
                style={[typography.body, { flex: 1, color: colors.text, textAlign: 'auto' }]}
              >
                {result.label}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      <View style={{ height: mapHeight, borderRadius: radius.input, overflow: 'hidden' }}>
        <MapView
          ref={mapRef}
          style={{ flex: 1 }}
          accessibilityLabel={t('mapPicker.map')}
          initialRegion={initialRegion}
          userInterfaceStyle={isDark ? 'dark' : 'light'}
          onPress={picker.onMapPress}
          onLongPress={picker.onMapPress}
        >
          {value ? (
            <Marker
              coordinate={value}
              title={t('mapPicker.pin')}
              draggable
              onDragEnd={(event) => picker.place(event.nativeEvent.coordinate)}
            />
          ) : null}
          {value && showRadius ? (
            <Circle
              center={value}
              radius={radiusMeters(radiusKm)}
              strokeColor={colors.primary}
              strokeWidth={2}
              fillColor={withAlpha(colors.primary, 0.18)}
            />
          ) : null}
        </MapView>
      </View>
      <Text style={[typography.tiny, { color: colors.textMuted }]}>{t('mapPicker.credit')}</Text>

      {showRadius ? <RadiusSlider value={radiusKm} onChange={onRadiusChange} /> : null}

      <Text
        accessibilityLiveRegion="polite"
        style={[typography.small, { color: colors.textMuted }]}
      >
        {value
          ? t('mapPicker.chosen', {
              place: picker.detecting ? t('mapPicker.detecting') : placeText(value),
            })
          : t('mapPicker.hint')}
      </Text>
      <FormError message={picker.locateError ? t(LOCATE_KEYS[picker.locateError]) : undefined} />
      <Button
        label={picker.locating ? t('mapPicker.locating') : t('mapPicker.myPosition')}
        variant="secondary"
        icon="crosshair"
        loading={picker.locating}
        onPress={picker.findMyPosition}
      />
    </View>
  );
}
