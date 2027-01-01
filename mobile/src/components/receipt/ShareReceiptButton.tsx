import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button, useToast } from '@/components/ui';
import { formatDate, formatPrice, currentLanguage } from '@/lib/format';
import type { Receipt } from '@/lib/receipt';
import { receiptHtml, type ReceiptPdfLabels } from '@/lib/receipt-pdf';

// "Partager le reçu (PDF)": makes a one-page PDF of the receipt with expo-print and opens the share sheet of
// the phone with expo-sharing. Both are in Expo Go. The same button for the client and the provider.
export function ShareReceiptButton({ receipt }: Readonly<{ receipt: Receipt }>) {
  const { t } = useTranslation();
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  const share = async () => {
    setBusy(true);
    try {
      const language = currentLanguage();
      const labels: ReceiptPdfLabels = {
        title: t('receipt.title'),
        number: t('receipt.number', { number: receipt.number }),
        issuedOn: t('receipt.issuedOn', {
          date: formatDate(receipt.issuedAt, language, { year: true }),
        }),
        footer: t('receipt.pdf.footer'),
        client: t('receipt.rows.client'),
        provider: t('receipt.rows.provider'),
        trade: t('receipt.rows.trade'),
        area: t('receipt.rows.area'),
        service: t('receipt.rows.services'),
        visit: t('receipt.rows.visit'),
        finalPrice: t('receipt.rows.final'),
      };
      const html = receiptHtml(receipt, language, labels, {
        date: (iso) => formatDate(iso, language, { year: true }),
        price: (millimes) => formatPrice(millimes / 1000, language),
      });
      if (!(await Sharing.isAvailableAsync())) {
        toast.show(t('receipt.pdf.unavailable'), 'error');
        return;
      }
      const { uri } = await Print.printToFileAsync({ html, width: 595, height: 842 });
      await Sharing.shareAsync(uri, {
        mimeType: 'application/pdf',
        UTI: 'com.adobe.pdf',
        dialogTitle: t('receipt.pdf.dialogTitle'),
      });
    } catch {
      toast.show(t('receipt.pdf.error'), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Button
      label={t('receipt.pdf.share')}
      variant="secondary"
      loading={busy}
      disabled={busy}
      accessibilityLabel={t('receipt.pdf.shareLabel')}
      onPress={() => void share()}
      testID="share-receipt"
    />
  );
}
