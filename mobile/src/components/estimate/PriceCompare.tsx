import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { estimateAmounts, type Estimate } from '@/lib/estimate';
import { formatPrice, formatPriceRange } from '@/lib/format';
import { useTheme } from '@/lib/theme';

// "Estimation" and "Prix final" side by side, on the booking of a finished job (M35). The client sees what
// was estimated and what was paid; when the provider explained a big difference, the reason is under them.
// Nothing is shown without a final price.
export function PriceCompare({
  estimate,
  finalPriceMillimes,
  reason,
}: Readonly<{
  estimate: Estimate | null;
  finalPriceMillimes: number | null;
  reason?: string | null;
}>) {
  const { t } = useTranslation();
  const { colors, typography, spacing } = useTheme();
  if (finalPriceMillimes === null) return null;

  const estimateText = estimate
    ? formatPriceRange(estimateAmounts(estimate).min, estimateAmounts(estimate).max)
    : null;
  const finalText = formatPrice(finalPriceMillimes / 1000);

  const column = (label: string, value: string, testID: string) => (
    <View
      accessible
      accessibilityLabel={`${label}: ${value}`}
      style={{ flex: 1, gap: spacing.xs }}
      testID={testID}
    >
      <Text style={[typography.small, { color: colors.textMuted }]}>{label}</Text>
      <Text style={[typography.title, { color: colors.text }]}>{value}</Text>
    </View>
  );

  return (
    <View style={{ gap: spacing.md }} testID="price-compare">
      <View style={{ flexDirection: 'row', gap: spacing.lg }}>
        {estimateText
          ? column(t('estimate.compare.estimate'), estimateText, 'compare-estimate')
          : null}
        {column(t('estimate.compare.final'), finalText, 'compare-final')}
      </View>
      {reason ? (
        <View style={{ gap: spacing.xs }}>
          <Text style={[typography.small, { color: colors.textMuted }]}>
            {t('estimate.compare.reason')}
          </Text>
          <Text style={[typography.body, { color: colors.text }]}>{reason}</Text>
        </View>
      ) : null}
    </View>
  );
}
