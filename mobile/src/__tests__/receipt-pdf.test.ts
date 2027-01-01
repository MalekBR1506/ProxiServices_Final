import {
  escapeHtml,
  firstName,
  MAX_SERVICES,
  PDF_BRAND,
  receiptFileName,
  receiptHtml,
  receiptPdfRows,
  type ReceiptPdfLabels,
} from '@/lib/receipt-pdf';
import type { Receipt } from '@/lib/receipt';

const receipt: Receipt = {
  number: 'DPN-2026-000123',
  issuedAt: '2026-12-08T11:05:00.000Z',
  visitAt: '2026-12-08T09:30:00.000Z',
  client: { name: 'Leila Karoui' },
  provider: { name: 'Sami Trabelsi' },
  trade: { fr: 'Plomberie', ar: 'سباكة', en: 'Plumbing' },
  area: { delegation: 'Ben Arous' },
  services: [{ title: 'Réparation chauffe-eau' }],
  estimate: { minMillimes: 80_000, maxMillimes: 100_000 },
  finalPriceMillimes: 95_000,
  finalPriceReason: null,
};

const labels: ReceiptPdfLabels = {
  title: 'Reçu',
  number: 'Reçu n° DPN-2026-000123',
  issuedOn: 'Émis le 8 décembre 2026',
  footer: 'Créé avec Depanini.',
  client: 'Client',
  provider: 'Artisan',
  trade: 'Métier',
  area: 'Zone',
  service: 'Service',
  visit: 'Date',
  finalPrice: 'Prix final',
};

const format = {
  date: () => '8 décembre 2026',
  price: (millimes: number) => `${millimes / 1000} DT`,
};

describe('the receipt PDF', () => {
  it('keeps only the first name', () => {
    expect(firstName('Leila Karoui')).toBe('Leila');
    expect(firstName('  Sami  ')).toBe('Sami');
    expect(firstName('')).toBe('');
  });

  it('escapes the html', () => {
    expect(escapeHtml('<b>"A" & \'B\'</b>')).toBe(
      '&lt;b&gt;&quot;A&quot; &amp; &#39;B&#39;&lt;/b&gt;',
    );
  });

  it('writes first names and the area, never a surname', () => {
    const rows = receiptPdfRows(receipt, 'fr', labels, format);
    const text = JSON.stringify(rows);
    expect(text).toContain('Leila');
    expect(text).toContain('Sami');
    expect(text).toContain('Ben Arous');
    expect(text).not.toContain('Karoui');
    expect(text).not.toContain('Trabelsi');
    expect(rows.find((row) => row.label === 'Prix final')?.value).toBe('95 DT');
  });

  it('leaves out the lines without a value', () => {
    const rows = receiptPdfRows(
      { ...receipt, trade: null, services: [], finalPriceMillimes: null },
      'fr',
      labels,
      format,
    );
    expect(rows.map((row) => row.label)).toEqual(['Date', 'Zone', 'Artisan', 'Client']);
  });

  it('writes at most a few services', () => {
    const services = Array.from({ length: 6 }, (_, i) => ({ title: `S${i}` }));
    const rows = receiptPdfRows({ ...receipt, services }, 'fr', labels, format);
    expect(rows[0]?.value.split(', ')).toHaveLength(MAX_SERVICES);
  });

  it('builds one page, right to left in Arabic, with the name of the app', () => {
    const fr = receiptHtml(receipt, 'fr', labels, format);
    expect(fr).toContain('dir="ltr"');
    expect(fr).toContain(PDF_BRAND);
    expect(fr).toContain('size: A4');
    expect(receiptHtml(receipt, 'ar', labels, format)).toContain('dir="rtl"');
  });

  it('names the file after the receipt number', () => {
    expect(receiptFileName(receipt)).toBe('Depanini-DPN-2026-000123');
  });
});
