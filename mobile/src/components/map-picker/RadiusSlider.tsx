import Feather from '@expo/vector-icons/Feather';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  I18nManager,
  Pressable,
  Text,
  View,
  type AccessibilityActionEvent,
  type GestureResponderEvent,
  type LayoutChangeEvent,
} from 'react-native';

import { minTouchTarget, useTheme } from '@/lib/theme';

import {
  RADIUS_MAX_KM,
  RADIUS_MIN_KM,
  clampRadius,
  fractionFromRadius,
  radiusFromFraction,
} from './picker';

const TRACK_HEIGHT = 6;
const THUMB = 28;

// The radius in km, from 1 to 50: a track to touch or drag, with "−" and "+" buttons (a precise
// way, and the way for people who cannot drag). No package: the track follows the finger with the
// responder events of React Native. The thumb sits at the start edge for the smallest radius, so the
// slider mirrors in Arabic.
export function RadiusSlider({
  value,
  onChange,
}: Readonly<{ value: number; onChange: (km: number) => void }>) {
  const { t } = useTranslation();
  const { colors, typography, spacing, radius } = useTheme();
  const [width, setWidth] = useState(0);
  const rtl = I18nManager.isRTL;
  const usable = Math.max(0, width - THUMB);
  const text = t('mapPicker.radiusValue', { km: value });

  const onLayout = (event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width);

  // locationX is measured from the left edge in both directions of writing; radiusFromFraction
  // turns it round for Arabic.
  const follow = (event: GestureResponderEvent) => {
    if (usable === 0) return;
    const fraction = (event.nativeEvent.locationX - THUMB / 2) / usable;
    const next = radiusFromFraction(fraction, rtl);
    if (next !== value) onChange(next);
  };

  const onAction = (event: AccessibilityActionEvent) => {
    if (event.nativeEvent.actionName === 'increment') onChange(clampRadius(value + 1));
    if (event.nativeEvent.actionName === 'decrement') onChange(clampRadius(value - 1));
  };

  const step = (delta: number) => onChange(clampRadius(value + delta));

  const stepButton = (delta: number, icon: 'plus' | 'minus', label: string, disabled: boolean) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => step(delta)}
      style={{
        width: minTouchTarget,
        height: minTouchTarget,
        borderRadius: radius.full,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: disabled ? 0.4 : 1,
      }}
    >
      <Feather name={icon} size={20} color={colors.text} />
    </Pressable>
  );

  return (
    <View style={{ gap: spacing.xs }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text style={[typography.bodyStrong, { color: colors.text }]}>
          {t('mapPicker.radiusLabel')}
        </Text>
        <Text
          accessibilityLiveRegion="polite"
          style={[typography.bodyStrong, { color: colors.accentText }]}
        >
          {text}
        </Text>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        {stepButton(-1, 'minus', t('mapPicker.radiusLess'), value <= RADIUS_MIN_KM)}
        <View
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={t('mapPicker.radiusLabel')}
          accessibilityValue={{ min: RADIUS_MIN_KM, max: RADIUS_MAX_KM, now: value, text }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={onAction}
          onLayout={onLayout}
          onStartShouldSetResponder={() => true}
          onMoveShouldSetResponder={() => true}
          onResponderTerminationRequest={() => false}
          onResponderGrant={follow}
          onResponderMove={follow}
          style={{ flex: 1, height: minTouchTarget, justifyContent: 'center' }}
        >
          {/* The children ignore touches, so locationX is always measured on the track. */}
          <View
            pointerEvents="none"
            style={{
              height: TRACK_HEIGHT,
              borderRadius: radius.full,
              backgroundColor: colors.line,
              marginHorizontal: THUMB / 2,
            }}
          >
            <View
              style={{
                width: `${fractionFromRadius(value) * 100}%`,
                height: TRACK_HEIGHT,
                borderRadius: radius.full,
                backgroundColor: colors.primary,
              }}
            />
          </View>
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              start: fractionFromRadius(value) * usable,
              width: THUMB,
              height: THUMB,
              borderRadius: radius.full,
              backgroundColor: colors.primary,
              borderWidth: 3,
              borderColor: colors.surface,
            }}
          />
        </View>
        {stepButton(1, 'plus', t('mapPicker.radiusMore'), value >= RADIUS_MAX_KM)}
      </View>
    </View>
  );
}
