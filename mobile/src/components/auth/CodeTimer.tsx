import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { Button } from '@/components/ui';
import { useTheme } from '@/lib/theme';

import { codeTime } from './code-timer';
import { codeTimerStrings } from './strings';

// How long the code is still valid, then the button that asks for a new one.
export function CodeTimer({
  sentAt,
  loading,
  onResend,
}: Readonly<{ sentAt: number; loading: boolean; onResend: () => void }>) {
  const { colors, typography, spacing } = useTheme();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const time = codeTime(sentAt, now);

  if (time.expired) {
    return (
      <View style={{ gap: spacing.sm }}>
        <Text accessibilityRole="alert" style={[typography.body, { color: colors.error }]}>
          {codeTimerStrings.expired}
        </Text>
        <Button
          label={codeTimerStrings.newCode}
          variant="secondary"
          loading={loading}
          onPress={onResend}
        />
      </View>
    );
  }

  return (
    <View style={{ gap: spacing.xs }}>
      <Text style={[typography.small, { color: time.urgent ? colors.error : colors.textMuted }]}>
        {codeTimerStrings.validFor(time.clock)}
      </Text>
      {time.slow ? (
        <Text style={[typography.small, { color: colors.textMuted }]}>{codeTimerStrings.slow}</Text>
      ) : null}
    </View>
  );
}
