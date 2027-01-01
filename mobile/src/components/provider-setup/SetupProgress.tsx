import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { SETUP_STEPS, progressPercent, stepNumber, type SetupStep } from '@/lib/provider-setup';
import { useTheme } from '@/lib/theme';

// "Étape 2 sur 5" and a bar that fills from the start side (so it grows to the left in Arabic).
export function SetupProgress({ step }: Readonly<{ step: SetupStep }>) {
  const { t } = useTranslation();
  const { colors, typography, spacing, radius } = useTheme();
  const percent = progressPercent(step);
  const label = t('providerSetup.stepOf', { current: stepNumber(step), total: SETUP_STEPS.length });
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: percent }}
      style={{ gap: spacing.sm }}
    >
      <Text style={[typography.small, { color: colors.textMuted }]}>{label}</Text>
      <View
        style={{
          height: spacing.sm,
          borderRadius: radius.full,
          backgroundColor: colors.surfaceAlt,
          overflow: 'hidden',
          flexDirection: 'row',
        }}
      >
        <View
          style={{
            width: `${percent}%`,
            backgroundColor: colors.accent,
            borderRadius: radius.full,
          }}
        />
      </View>
    </View>
  );
}
