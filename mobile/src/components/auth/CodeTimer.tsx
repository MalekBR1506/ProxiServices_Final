import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { useTheme } from '@/lib/theme';

import { codeTime } from './code-timer';
import { codeTimerStrings } from './strings';

// How long the code is still valid. The screen has the button that asks for a new one.
export function CodeTimer({ sentAt }: Readonly<{ sentAt: number }>) {
  const { colors, typography, spacing } = useTheme();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const time = codeTime(sentAt, now);

  if (time.expired) {
    return (
      <Text accessibilityRole="alert" style={[typography.body, { color: colors.error }]}>
        {codeTimerStrings.expired}
      </Text>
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
