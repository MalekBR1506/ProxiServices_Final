import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useTheme } from '@/lib/theme';

// Placeholder rows with the layout of the real ones, while the first page loads.
export function ReportsSkeleton() {
  const { colors, spacing, radius, statRow } = useTheme();
  const { t } = useTranslation();
  const block = { backgroundColor: colors.surfaceAlt, borderRadius: radius.thumbnail } as const;

  return (
    <View accessibilityLabel={t('reports.loading')} accessibilityState={{ busy: true }}>
      {[0, 1, 2, 3].map((index) => (
        <View
          key={index}
          style={{
            gap: spacing.sm,
            paddingVertical: spacing.lg,
            borderBottomWidth: statRow.dividerWidth,
            borderBottomColor: colors.line,
          }}
        >
          <View style={[block, { width: '30%', height: spacing.xl }]} />
          <View style={[block, { width: '65%', height: spacing.xl }]} />
          <View style={[block, { width: '50%', height: spacing.lg }]} />
        </View>
      ))}
    </View>
  );
}
