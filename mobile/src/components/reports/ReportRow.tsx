import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';

import { Badge } from '@/components/ui';
import {
  describeStatus,
  reasonLabel,
  rowDate,
  rowSpoken,
  rowSubtitle,
  type AdminReport,
} from '@/lib/reports';
import { minTouchTarget, useTheme } from '@/lib/theme';

// One report of the admin list (docs/design/screens/20-admin-reports.png): the status badge and the date,
// the reason as the title, then the booking and who reports whom. A hairline under it, no card. The
// whole row is one button that opens the report; a screen reader reads it as one sentence.
export function ReportRow({
  report,
  now,
  onPress,
}: Readonly<{ report: AdminReport; now: Date; onPress: () => void }>) {
  const { colors, typography, spacing, statRow } = useTheme();
  const { t } = useTranslation();
  const look = describeStatus(report.status, t);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={rowSpoken(report, now, t)}
      accessibilityHint={t('reports.row.hint')}
      testID={`report-row-${report.id}`}
      onPress={onPress}
      style={{
        minHeight: minTouchTarget,
        gap: spacing.sm,
        paddingVertical: spacing.lg,
        borderBottomWidth: statRow.dividerWidth,
        borderBottomColor: colors.line,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Badge label={look.label} variant={look.variant} icon={look.icon} />
        <Text style={[typography.small, { color: colors.textMuted }]}>{rowDate(report, now)}</Text>
      </View>
      <Text style={[typography.heading, { color: colors.text }]}>
        {reasonLabel(report.reason, t)}
      </Text>
      <Text numberOfLines={2} style={[typography.body, { color: colors.textMuted }]}>
        {rowSubtitle(report, t)}
      </Text>
    </Pressable>
  );
}
