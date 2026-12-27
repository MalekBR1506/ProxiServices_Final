import { useRouter } from 'expo-router';
import { Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { Button } from '@/components/ui';
import {
  OPEN_REPORT_LABEL,
  REPORT_LABEL,
  reportAccessibilityLabel,
  reportHref,
} from '@/lib/reports';
import { useTheme } from '@/lib/theme';

// "Signaler un problème": opens the report form of a booking. `name` is the other person, for screen
// readers. Show it only when canReport(booking) is true (lib/reports.ts).
export function ReportButton({
  bookingId,
  name,
  style,
  open = false,
}: Readonly<{ bookingId: string; name: string; style?: StyleProp<ViewStyle>; open?: boolean }>) {
  const router = useRouter();
  const { colors, typography } = useTheme();

  // Already reported: the state is shown instead of a form that would be refused.
  if (open) {
    return (
      <View style={style}>
        <Text style={[typography.small, { color: colors.textMuted, textAlign: 'center' }]}>
          {OPEN_REPORT_LABEL}
        </Text>
      </View>
    );
  }

  return (
    <Button
      label={REPORT_LABEL}
      variant="ghost"
      size="sm"
      icon="flag"
      accessibilityLabel={reportAccessibilityLabel(name)}
      onPress={() => router.push(reportHref(bookingId))}
      style={style}
      testID={`report-button-${bookingId}`}
    />
  );
}
