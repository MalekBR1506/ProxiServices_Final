import { useEffect } from 'react';
import { AccessibilityInfo, BackHandler, Text, View } from 'react-native';

import { Button, Card } from '@/components/ui';
import { useTheme } from '@/lib/theme';

import type { BookingStrings } from './strings';

export type SummaryRow = Readonly<{ label: string; value: string }>;

// What will be sent, to be read before it is: "Confirmer" sends, "Modifier" (or the Android back
// button) returns to the form with everything still in it.
export function BookingSummary({
  rows,
  strings,
  sending,
  sent,
  onConfirm,
  onEdit,
}: Readonly<{
  rows: readonly SummaryRow[];
  strings: BookingStrings;
  sending: boolean;
  sent: boolean;
  onConfirm: () => void;
  onEdit: () => void;
}>) {
  const { colors, typography, spacing, auth } = useTheme();

  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(strings.summaryTitle);
  }, [strings]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      onEdit();
      return true;
    });
    return () => subscription.remove();
  }, [onEdit]);

  return (
    <View style={{ gap: auth.fieldGap }}>
      <Text accessibilityRole="header" style={[typography.title, { color: colors.text }]}>
        {strings.summaryTitle}
      </Text>

      <Card style={{ gap: spacing.lg }}>
        {rows.map((row) => (
          <View key={row.label} accessible style={{ gap: auth.titleGap / 2 }}>
            <Text style={[typography.small, { color: colors.textMuted }]}>{row.label}</Text>
            <Text style={[typography.body, { color: colors.text }]}>{row.value}</Text>
          </View>
        ))}
      </Card>

      <Button
        label={sent ? strings.sent : strings.confirm}
        testID="booking-confirm"
        variant="action"
        loading={sending}
        disabled={sent}
        onPress={onConfirm}
      />
      <Button
        label={strings.edit}
        variant="secondary"
        disabled={sending || sent}
        onPress={onEdit}
      />
    </View>
  );
}
