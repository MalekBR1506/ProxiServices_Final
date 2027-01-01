// The receipt as a one-page PDF (M36). Pure rules here, no React and no native module: the text of the
// page is built from the receipt and the words of the current language, and `ShareReceiptButton` turns it
// into a PDF with expo-print and gives it to expo-sharing. Tested in __tests__/receipt-pdf.test.ts.
//
// What the page shows: the name of the app, the number of the receipt, the booking (service, trade, date,
// AREA only: never the address of the client), the final price, and the FIRST names of the client and the
// provider. Nothing else of the person (no surname, phone, email or address).

import type { AppLanguage } from '@/i18n/languages';

import { tradeName, type Receipt } from './receipt';

export const PDF_BRAND = 'Depanini';

// A printed page is always light, whatever the mode of the phone: fixed values, the light palette of the app.
const PAGE = {
  text: '#241C17',
  muted: '#6F6257',
  line: '#D9CFC2',
  brand: '#4B5A2A',
} as const;

// The most services written on the page, so that one page is always enough.
export const MAX_SERVICES = 3;

export type ReceiptPdfLabels = Readonly<{
  title: string;
  number: string;
  issuedOn: string;
  footer: string;
  client: string;
  provider: string;
  trade: string;
  area: string;
  service: string;
  visit: string;
  finalPrice: string;
}>;

export type ReceiptPdfFormat = Readonly<{
  date: (iso: string) => string;
  price: (millimes: number) => string;
}>;

export type ReceiptPdfRow = Readonly<{ label: string; value: string }>;

// "Leila Karoui" -> "Leila". A blank name gives an empty text.
export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? '';
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// The lines of the page, in order. A line without a value is left out (no trade, no service, no price).
export function receiptPdfRows(
  receipt: Receipt,
  language: AppLanguage,
  labels: ReceiptPdfLabels,
  format: ReceiptPdfFormat,
): ReceiptPdfRow[] {
  const rows: ReceiptPdfRow[] = [];
  const services = receipt.services.slice(0, MAX_SERVICES).map((service) => service.title);
  if (services.length > 0) rows.push({ label: labels.service, value: services.join(', ') });
  const trade = tradeName(receipt.trade, language);
  if (trade) rows.push({ label: labels.trade, value: trade });
  rows.push({ label: labels.visit, value: format.date(receipt.visitAt) });
  rows.push({ label: labels.area, value: receipt.area.delegation });
  if (receipt.finalPriceMillimes !== null) {
    rows.push({ label: labels.finalPrice, value: format.price(receipt.finalPriceMillimes) });
  }
  rows.push({ label: labels.provider, value: firstName(receipt.provider.name) });
  rows.push({ label: labels.client, value: firstName(receipt.client.name) });
  return rows.filter((row) => row.value !== '');
}

// The HTML of the page (A4, one page), right to left for Arabic.
export function receiptHtml(
  receipt: Receipt,
  language: AppLanguage,
  labels: ReceiptPdfLabels,
  format: ReceiptPdfFormat,
): string {
  const direction = language === 'ar' ? 'rtl' : 'ltr';
  const rows = receiptPdfRows(receipt, language, labels, format)
    .map((row) => `<tr><th>${escapeHtml(row.label)}</th><td>${escapeHtml(row.value)}</td></tr>`)
    .join('');

  return `<!DOCTYPE html>
<html lang="${language}" dir="${direction}">
<head>
<meta charset="utf-8" />
<style>
  @page { size: A4; margin: 24mm 20mm; }
  body { font-family: -apple-system, 'Segoe UI', Roboto, Arial, sans-serif; color: ${PAGE.text}; }
  h1 { margin: 0; font-size: 30px; letter-spacing: 1px; color: ${PAGE.brand}; }
  h2 { margin: 6px 0 0; font-size: 20px; font-weight: 600; }
  p { margin: 4px 0; color: ${PAGE.muted}; font-size: 14px; }
  table { width: 100%; margin-top: 28px; border-collapse: collapse; }
  th, td { padding: 12px 0; border-bottom: 1px solid ${PAGE.line}; font-size: 16px; vertical-align: top; }
  th { width: 40%; text-align: start; font-weight: 600; color: ${PAGE.muted}; }
  td { text-align: start; }
  .footer { margin-top: 36px; font-size: 12px; }
</style>
</head>
<body>
<h1>${escapeHtml(PDF_BRAND)}</h1>
<h2>${escapeHtml(labels.title)}</h2>
<p>${escapeHtml(labels.number)}</p>
<p>${escapeHtml(labels.issuedOn)}</p>
<table>${rows}</table>
<p class="footer">${escapeHtml(labels.footer)}</p>
</body>
</html>`;
}

// The name of the file, without the extension: "Depanini-DPN-2026-000123".
export function receiptFileName(receipt: Receipt): string {
  return `${PDF_BRAND}-${receipt.number.replace(/[^A-Za-z0-9-]/g, '')}`;
}
