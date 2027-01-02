import Feather from '@expo/vector-icons/Feather';
import { Redirect, useRouter } from 'expo-router';
import { useState } from 'react';
import { I18nManager, Pressable, Text, View } from 'react-native';
import MapView, { Circle, Marker, Polygon, type MapPressEvent } from 'react-native-maps';

import { FormError } from '@/components/auth/FormError';
import { coordinatesOf, regionFor, roundCoordinates } from '@/components/provider/location';
import type { ProviderProfile } from '@/components/provider/profile';
import { updateProviderProfile } from '@/components/provider/profile-edit';
import {
  areaFromDraft,
  draftFrom,
  editorHint,
  POLYGON_MIN_POINTS,
  RADIUS_MAX_KM,
  RADIUS_MIN_KM,
  regionForArea,
  saveErrorMessage,
  serviceAreaOf,
  serviceAreaTexts,
  tapMap,
  undoLastPoint,
  type AreaDraft,
  type AreaMode,
  type ServiceArea,
} from '@/components/provider/service-area';
import { useProviderProfile } from '@/components/provider/useProviderProfile';
import { GREATER_TUNIS_REGION } from '@/components/search/map';
import { Slider } from '@/components/slider/Slider';
import {
  Button,
  ErrorState,
  LoadingState,
  Screen,
  SegmentedControl,
  useToast,
} from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { homeHref } from '@/lib/auth-routes';
import { useAppLocale } from '@/lib/locale';
import { minTouchTarget, useTheme, withAlpha } from '@/lib/theme';

// "Zone d'intervention" (R15): the provider says where it works, as a circle (tap the centre, then the
// radius slider, 5 to 50 km) or a drawn zone (tap the corners, undo the last one). Saved with PUT
// /api/provider/profile { serviceArea }; the server checks the shape and that the zone is in Tunisia.
// It lives in (app)/ like every screen that is not a tab, so the role is checked here.
export default function ServiceAreaScreen() {
  const { user } = useAuth();
  if (user?.role !== 'PROVIDER') return <Redirect href={homeHref(user)} />;
  return <ServiceAreaLoader />;
}

function ServiceAreaLoader() {
  const router = useRouter();
  const { colors, typography, spacing, radius } = useTheme();
  const locale = useAppLocale();
  const texts = serviceAreaTexts(locale);
  const profile = useProviderProfile();

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/account'));

  return (
    <Screen contentStyle={{ gap: spacing.lg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={texts.back}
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
          style={[typography.title, { color: colors.text, flex: 1 }]}
        >
          {texts.title}
        </Text>
      </View>
      <Text style={[typography.body, { color: colors.textMuted }]}>{texts.intro}</Text>
      {profile.state.status === 'loading' ? <LoadingState label={texts.loading} /> : null}
      {profile.state.status === 'error' ? (
        <ErrorState
          title={texts.errorTitle}
          message={profile.state.message}
          onRetry={profile.retry}
          retryLabel={texts.retry}
        />
      ) : null}
      {profile.state.status === 'ready' ? <Editor profile={profile.state.profile} /> : null}
    </Screen>
  );
}

function Editor({ profile }: Readonly<{ profile: ProviderProfile }>) {
  const { colors, typography, spacing, radius, isDark } = useTheme();
  const toast = useToast();
  const locale = useAppLocale();
  const texts = serviceAreaTexts(locale);
  const [saved, setSaved] = useState<ServiceArea | null>(() => serviceAreaOf(profile));
  const [draft, setDraft] = useState<AreaDraft>(() => draftFrom(serviceAreaOf(profile)));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [initialRegion] = useState(() => {
    const area = serviceAreaOf(profile);
    if (area !== null) return regionForArea(area);
    const base = coordinatesOf(profile);
    return base === null ? GREATER_TUNIS_REGION : regionFor({ centre: base, zoomed: false });
  });

  const area = areaFromDraft(draft);
  const change = (next: AreaDraft) => {
    setDraft(next);
    setMessage(null);
  };
  const onMapPress = (event: MapPressEvent) =>
    change(tapMap(draft, roundCoordinates(event.nativeEvent.coordinate)));

  const send = async (value: ServiceArea | null) => {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    try {
      const updated = await updateProviderProfile({ serviceArea: value });
      const stored = serviceAreaOf(updated);
      setSaved(stored);
      if (value === null) setDraft(draftFrom(null));
      toast.show(value === null ? texts.removed : texts.saved, 'success');
    } catch (error) {
      setMessage(saveErrorMessage(error, texts));
    } finally {
      setBusy(false);
    }
  };

  const modes: { value: AreaMode; label: string }[] = [
    { value: 'circle', label: texts.modeCircle },
    { value: 'polygon', label: texts.modePolygon },
  ];

  return (
    <View style={{ gap: spacing.lg }}>
      <SegmentedControl
        options={modes}
        value={draft.mode}
        onChange={(mode) => change({ ...draft, mode })}
        accessibilityLabel={texts.modeLabel}
      />
      <View
        style={{
          height: 340,
          borderRadius: radius.categoryCard,
          overflow: 'hidden',
          backgroundColor: colors.surfaceAlt,
        }}
      >
        <MapView
          style={{ flex: 1 }}
          initialRegion={initialRegion}
          onPress={onMapPress}
          accessibilityLabel={texts.mapLabel}
          userInterfaceStyle={isDark ? 'dark' : 'light'}
        >
          {draft.mode === 'circle' && draft.center !== null ? (
            <>
              <Circle
                center={draft.center}
                radius={draft.radiusKm * 1000}
                strokeColor={colors.primary}
                strokeWidth={2}
                fillColor={withAlpha(colors.primary, 0.15)}
              />
              <Marker coordinate={draft.center} pinColor={colors.primary} />
            </>
          ) : null}
          {draft.mode === 'polygon' && draft.points.length >= POLYGON_MIN_POINTS ? (
            <Polygon
              coordinates={[...draft.points]}
              strokeColor={colors.primary}
              strokeWidth={2}
              fillColor={withAlpha(colors.primary, 0.15)}
            />
          ) : null}
          {draft.mode === 'polygon'
            ? draft.points.map((point, index) => (
                <Marker
                  key={`${index}:${point.latitude}:${point.longitude}`}
                  coordinate={point}
                  anchor={{ x: 0.5, y: 0.5 }}
                  accessibilityLabel={texts.pointLabel(index + 1)}
                >
                  <View
                    style={{
                      width: 14,
                      height: 14,
                      borderRadius: radius.full,
                      backgroundColor: colors.primary,
                      borderWidth: 2,
                      borderColor: colors.surface,
                    }}
                  />
                </Marker>
              ))
            : null}
        </MapView>
      </View>
      <Text
        accessibilityLiveRegion="polite"
        style={[typography.small, { color: colors.textMuted }]}
      >
        {editorHint(draft, texts)}
      </Text>

      {draft.mode === 'circle' ? (
        <Slider
          label={texts.radius}
          values={[draft.radiusKm]}
          onChange={([radiusKm]) => change({ ...draft, radiusKm })}
          min={RADIUS_MIN_KM}
          max={RADIUS_MAX_KM}
          step={1}
          format={texts.km}
          increaseLabel={texts.increase}
          decreaseLabel={texts.decrease}
        />
      ) : (
        <Button
          label={texts.undo}
          variant="secondary"
          icon="corner-up-left"
          disabled={draft.points.length === 0}
          onPress={() => change(undoLastPoint(draft))}
        />
      )}

      <FormError message={message ?? undefined} />
      {saved === null ? (
        <Text style={[typography.small, { color: colors.textMuted }]}>{texts.noArea}</Text>
      ) : null}

      <Button
        label={busy ? texts.saving : texts.save}
        loading={busy}
        disabled={area === null || busy}
        onPress={() => void send(area)}
      />
      {saved === null ? null : (
        <Button
          label={texts.remove}
          variant="ghost"
          icon="trash-2"
          disabled={busy}
          onPress={() => void send(null)}
        />
      )}
    </View>
  );
}
