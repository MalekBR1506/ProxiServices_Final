import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Switch, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { Button, Card, Sheet, useToast } from '@/components/ui';
import { ApiError } from '@/lib/api';
import { formatDate } from '@/lib/format';
import {
  isPausedNow,
  lastPausedDay,
  PAUSE_PRESETS,
  pauseStatusText,
  type PausePreset,
} from '@/lib/pause';
import { minTouchTarget, useTheme } from '@/lib/theme';

import { usePause } from './usePause';

// "Disponible / En pause" of a provider, at the top of the Profil and Demandes screens. Turning the
// switch off asks "Jusqu'à quand ?" in a sheet (tomorrow, 3 days, 1 week, until I come back: no date
// picker); turning it on makes the provider available at once.
export function PauseSwitch({ style }: Readonly<{ style?: StyleProp<ViewStyle> }>) {
  const { colors, typography, spacing } = useTheme();
  const { t } = useTranslation();
  const toast = useToast();
  const { pause, loadFailed, busy, change } = usePause();
  const [choosing, setChoosing] = useState(false);

  const now = new Date();
  const paused = pause !== null && isPausedNow(pause, now);
  const status = pause === null ? null : pauseStatusText(pause, now);
  let statusLine = loadFailed ? t('pause.failed') : '';
  if (status !== null && status.key === 'pause.pausedUntil') {
    statusLine = t('pause.pausedUntil', { date: formatDate(lastPausedDay(status.until)) });
  } else if (status !== null) {
    statusLine = t(status.key);
  }

  const run = async (preset: PausePreset | null) => {
    setChoosing(false);
    try {
      const next = await change(preset);
      toast.show(next.paused ? t('pause.pausedToast') : t('pause.resumedToast'), 'success');
    } catch (error) {
      const network = error instanceof ApiError && error.code === 'NETWORK_ERROR';
      toast.show(network ? t('errors.network') : t('pause.failed'), 'error');
    }
  };

  // The switch is "Disponible": on when the provider takes new requests.
  const toggle = (available: boolean) => {
    if (available) void run(null);
    else setChoosing(true);
  };

  const disabled = pause === null || busy;

  return (
    <Card style={style}>
      <Pressable
        accessibilityRole="switch"
        accessibilityLabel={t('pause.switchLabel')}
        accessibilityHint={statusLine}
        accessibilityState={{ checked: !paused, disabled, busy }}
        disabled={disabled}
        onPress={() => toggle(paused)}
        testID="pause-switch"
        style={{
          minHeight: minTouchTarget,
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.md,
        }}
      >
        <View style={{ flex: 1, gap: spacing.xs }}>
          <Text style={[typography.bodyStrong, { color: colors.text }]}>
            {paused ? t('pause.paused') : t('pause.available')}
          </Text>
          {statusLine ? (
            <Text style={[typography.small, { color: colors.textMuted }]}>{statusLine}</Text>
          ) : null}
        </View>
        {/* The row is the control for screen readers: the Switch itself is not a second stop. */}
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Switch
            value={!paused}
            onValueChange={toggle}
            disabled={disabled}
            trackColor={{ false: colors.surfaceAlt, true: colors.primary }}
            thumbColor={colors.surface}
            ios_backgroundColor={colors.surfaceAlt}
          />
        </View>
      </Pressable>

      <Sheet
        visible={choosing}
        onClose={() => setChoosing(false)}
        title={t('pause.chooseTitle')}
        closeLabel={t('buttons.close')}
      >
        <View style={{ gap: spacing.md }}>
          <Text style={[typography.body, { color: colors.textMuted }]}>
            {t('pause.pausedHint')}
          </Text>
          {PAUSE_PRESETS.map((preset) => (
            <Button
              key={preset}
              label={t(`pause.presets.${preset}`)}
              variant="secondary"
              onPress={() => void run(preset)}
              testID={`pause-preset-${preset}`}
            />
          ))}
          <Button label={t('buttons.cancel')} variant="ghost" onPress={() => setChoosing(false)} />
        </View>
      </Sheet>
    </Card>
  );
}
