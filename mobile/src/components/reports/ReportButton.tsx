import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { Button } from '@/components/ui';
import { openReportLabel, reportAccessibilityLabel, reportHref, reportLabel } from '@/lib/reports';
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
  const { t } = useTranslation();

  // Already reported: the state is shown instead of a form that would be refused.
  if (open) {
    return (
      <View style={style}>
        <Text style={[typography.small, { color: colors.textMuted, textAlign: 'center' }]}>
          {openReportLabel(t)}
        </Text>
      </View>
    );
  }

  return (
    <Button
      label={reportLabel(t)}
      variant="ghost"
      size="sm"
      icon="flag"
      accessibilityLabel={reportAccessibilityLabel(name, t)}
      onPress={() => router.push(reportHref(bookingId))}
      style={style}
      testID={`report-button-${bookingId}`}
    />
  );
}
