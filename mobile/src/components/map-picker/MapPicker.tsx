import Feather from '@expo/vector-icons/Feather';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';
import MapView, { Marker, Polygon } from 'react-native-maps';

import { FormError } from '@/components/auth/FormError';
import { Button, SegmentedControl } from '@/components/ui';
import { minTouchTarget, useTheme } from '@/lib/theme';

import { GREATER_TUNIS, regionFor } from '../provider/location';
import { RadiusSlider } from './RadiusSlider';
import {
  QUERY_MAX,
  circlePoints,
  creditKey,
  isUsablePlace,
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

type MapKind = 'standard' | 'hybrid';

// Choose a place: search by name (suggestions from GET /api/geo/search), touch or hold the map or move
// the pin (its name comes from GET /api/geo/place), or use "Ma position". With `radiusKm` and
// `onRadiusChange` it also shows a radius from 3 to 50 km as a circle around the pin. With `onConfirm`
// it ends with a "Utiliser : <place>" button, disabled until the pin has a real place in Tunisia.
// The parent owns the chosen place (`value`, `onChange`). The parent screen is the one that avoids the
// keyboard (a Screen or a KeyboardAvoidingView).
export function MapPicker({
  value,
  onChange,
  radiusKm,
  onRadiusChange,
  onConfirm,
  autoLocate = false,
  mapHeight = 280,
}: Readonly<{
  value: PickedPlace | null;
  onChange: (place: PickedPlace) => void;
  radiusKm?: number;
  onRadiusChange?: (km: number) => void;
  onConfirm?: (place: PickedPlace & { label: string }) => void;
  // Start "Ma position" when the picker opens.
  autoLocate?: boolean;
  mapHeight?: number;
}>) {
  const { t } = useTranslation();
  const { colors, typography, spacing, radius, isDark } = useTheme();
  const showRadius = radiusKm !== undefined && onRadiusChange !== undefined;
  const mapRef = useRef<MapView>(null);
  const [mapKind, setMapKind] = useState<MapKind>('standard');
  const picker = useMapPicker({
    mapRef,
    value,
    onChange,
    radiusKm: showRadius ? radiusKm : undefined,
  });
  const credit = creditKey(picker.source);

  const autoStarted = useRef(false);
  const startLocating = picker.findMyPosition;
  useEffect(() => {
    if (!autoLocate || autoStarted.current) return;
    autoStarted.current = true;
    void startLocating();
  }, [autoLocate, startLocating]);

  const start = {
    centre: value ?? GREATER_TUNIS,
    zoomed: value !== null,
  };
  const initialRegion =
    showRadius && value !== null ? regionForRadius(value, radiusKm) : regionFor(start);
  const usablePlace = isUsablePlace(value) ? value : null;

  // A message with a small "↻ Réessayer" button (not a row with an arrow).
  const retryLine = (message: string, onRetry: () => void) => (
    <View style={{ gap: spacing.xs }}>
      <FormError message={message} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('buttons.retry')}
        onPress={onRetry}
        style={{
          minHeight: minTouchTarget,
          alignSelf: 'flex-start',
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.xs,
          paddingHorizontal: spacing.sm,
        }}
      >
        <Feather name="refresh-cw" size={16} color={colors.accentText} />
        <Text style={[typography.bodyStrong, { color: colors.accentText }]}>
          {t('buttons.retry')}
        </Text>
      </Pressable>
    </View>
  );
  const failureText = picker.online ? t('mapPicker.searchFailed') : t('errors.offline');

  let statusLine;
  if (picker.status === 'none') {
    statusLine = <FormError message={t('mapPicker.outside')} />;
  } else if (picker.status === 'error') {
    statusLine = retryLine(failureText, picker.retryDetection);
  } else {
    let text = t('mapPicker.hint');
    if (picker.status === 'detecting') text = t('mapPicker.detecting');
    else if (picker.status === 'approximate') text = t('mapPicker.approximate');
    else if (picker.status === 'ready') text = '';
    statusLine = (
      <View style={{ gap: spacing.xs }}>
        {text === '' ? null : (
          <Text
            accessibilityLiveRegion="polite"
            style={[typography.small, { color: colors.textMuted }]}
          >
            {text}
          </Text>
        )}
        {picker.fromGps && picker.status !== 'detecting' ? (
          <Text style={[typography.small, { color: colors.textMuted }]}>
            {t('mapPicker.moveHint')}
          </Text>
        ) : null}
      </View>
    );
  }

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
            <View style={{ padding: spacing.md }}>{retryLine(failureText, picker.retry)}</View>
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
          mapType={mapKind}
          userInterfaceStyle={isDark ? 'dark' : 'light'}
          onPress={picker.onMapPress}
          onLongPress={picker.onMapPress}
        >
          {value && showRadius ? (
            <Polygon
              coordinates={circlePoints(value, radiusKm)}
              strokeColor={colors.primary}
              strokeWidth={3}
              fillColor={withAlpha(colors.primary, 0.22)}
            />
          ) : null}
          {value ? (
            <Marker
              coordinate={value}
              title={value.label ?? undefined}
              draggable
              // The tip of the pin (bottom centre of the icon) is on the point.
              anchor={{ x: 0.5, y: 1 }}
              onDragEnd={(event) => picker.place(event.nativeEvent.coordinate)}
            >
              <Feather name="map-pin" size={40} color={colors.accent} />
            </Marker>
          ) : null}
        </MapView>
      </View>
      <SegmentedControl
        options={[
          { value: 'standard', label: t('mapPicker.plan') },
          { value: 'hybrid', label: t('mapPicker.satellite') },
        ]}
        value={mapKind}
        onChange={setMapKind}
        accessibilityLabel={t('mapPicker.mapType')}
      />
      {credit === null ? null : (
        <Text style={[typography.tiny, { color: colors.textMuted }]}>{t(credit)}</Text>
      )}

      {showRadius ? <RadiusSlider value={radiusKm} onChange={onRadiusChange} /> : null}

      {statusLine}
      <FormError message={picker.locateError ? t(LOCATE_KEYS[picker.locateError]) : undefined} />
      <Button
        label={picker.locating ? t('mapPicker.locating') : t('mapPicker.myPosition')}
        variant="secondary"
        icon="crosshair"
        loading={picker.locating}
        onPress={picker.findMyPosition}
      />
      {onConfirm ? (
        <Button
          label={
            usablePlace
              ? t('mapPicker.use', { place: usablePlace.label })
              : t('mapPicker.useDisabled')
          }
          variant="action"
          disabled={usablePlace === null}
          onPress={() => usablePlace && onConfirm(usablePlace)}
        />
      ) : null}
    </View>
  );
}
