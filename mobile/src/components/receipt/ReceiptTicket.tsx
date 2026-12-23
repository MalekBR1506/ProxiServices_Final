import { useTranslation } from 'react-i18next';
import { I18nManager, Text, View } from 'react-native';

import { estimateAmounts } from '@/lib/estimate';
import { formatDate, formatPrice, formatPriceRange, currentLanguage } from '@/lib/format';
import {
  receiptRows,
  tradeName,
  type Receipt,
  type ReceiptCopy,
  type ReceiptRowKey,
} from '@/lib/receipt';
import { useTheme } from '@/lib/theme';

// The receipt as a paper ticket: the number on top, a dashed line, one row per fact, a dashed line, the
// price. Every row is one element for the screen reader ("Client: Leila Karoui"), and the whole ticket
// follows the direction of the language (start and end, no left and right).
export function ReceiptTicket({
  receipt,
  copy,
}: Readonly<{ receipt: Receipt; copy: ReceiptCopy }>) {
  const { t } = useTranslation();
  const { colors, typography, spacing, radius } = useTheme();
  const language = currentLanguage();

  const value = (key: ReceiptRowKey): string => {
    switch (key) {
      case 'client':
        return receipt.client.name;
      case 'provider':
        return receipt.provider.name;
      case 'trade':
        return tradeName(receipt.trade, language) ?? '';
      case 'area':
        return receipt.area.delegation;
      case 'services':
        return receipt.services.map((service) => service.title).join(', ');
      case 'visit':
        return formatDate(receipt.visitAt, language, { year: true });
      case 'estimate': {
        if (!receipt.estimate) return '';
        const { min, max } = estimateAmounts(receipt.estimate);
        return formatPriceRange(min, max, language);
      }
      case 'final':
        return formatPrice((receipt.finalPriceMillimes ?? 0) / 1000, language);
    }
  };

  const dashed = (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        borderTopWidth: 1.5,
        borderStyle: 'dashed',
        borderColor: colors.line,
        marginVertical: spacing.md,
      }}
    />
  );

  const rows = receiptRows(receipt).filter((key) => key !== 'final');

  return (
    <View
      testID="receipt-ticket"
      style={{
        backgroundColor: colors.surface,
        borderRadius: radius.quote,
        borderWidth: 1,
        borderColor: colors.line,
        padding: spacing.lg,
      }}
    >
      <View accessible accessibilityRole="header" style={{ gap: spacing.xs }}>
        <Text style={[typography.small, { color: colors.textMuted }]}>
          {t(copy === 'client' ? 'receipt.copyClient' : 'receipt.copyProvider')}
        </Text>
        <Text style={[typography.title, { color: colors.text }]}>
          {t('receipt.number', { number: receipt.number })}
        </Text>
        <Text style={[typography.body, { color: colors.textMuted }]}>
          {t('receipt.issuedOn', { date: formatDate(receipt.issuedAt, language, { year: true }) })}
        </Text>
      </View>
      {dashed}
      <View style={{ gap: spacing.md }}>
        {rows.map((key) => (
          <View
            key={key}
            accessible
            accessibilityLabel={`${t(`receipt.rows.${key}`)}: ${value(key)}`}
            style={{ flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md }}
          >
            <Text style={[typography.body, { color: colors.textMuted }]}>
              {t(`receipt.rows.${key}`)}
            </Text>
            <Text
              style={[
                typography.bodyStrong,
                { color: colors.text, flex: 1, textAlign: I18nManager.isRTL ? 'left' : 'right' },
              ]}
            >
              {value(key)}
            </Text>
          </View>
        ))}
      </View>
      {receipt.finalPriceMillimes !== null ? (
        <>
          {dashed}
          <View
            accessible
            accessibilityLabel={`${t('receipt.rows.final')}: ${value('final')}`}
            style={{ gap: spacing.xs }}
          >
            <Text style={[typography.small, { color: colors.textMuted }]}>
              {t('receipt.rows.final')}
            </Text>
            <Text style={[typography.display, { color: colors.text }]}>{value('final')}</Text>
            {receipt.finalPriceReason ? (
              <Text style={[typography.small, { color: colors.textMuted }]}>
                {t('receipt.reason', { reason: receipt.finalPriceReason })}
              </Text>
            ) : null}
          </View>
        </>
      ) : null}
    </View>
  );
}
