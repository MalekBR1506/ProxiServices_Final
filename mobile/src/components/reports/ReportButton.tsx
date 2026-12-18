import { useRouter } from 'expo-router';
import type { StyleProp, ViewStyle } from 'react-native';

import { Button } from '@/components/ui';
import { REPORT_LABEL, reportAccessibilityLabel, reportHref } from '@/lib/reports';

// "Signaler un problème": opens the report form of a booking. `name` is the other person, for screen
// readers. Show it only when canReport(booking) is true (lib/reports.ts).
export function ReportButton({
  bookingId,
  name,
  style,
}: Readonly<{ bookingId: string; name: string; style?: StyleProp<ViewStyle> }>) {
  const router = useRouter();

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
