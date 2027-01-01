// The receipt of a finished job (M36; docs/api-contract.md, "Receipt of a finished job"). Pure rules
// here, no React, tested in __tests__/receipt.test.ts. The texts are in the dictionaries (group "receipt").

export type Receipt = {
  number: string;
  issuedAt: string;
  visitAt: string;
  client: { name: string };
  provider: { name: string };
  trade: { fr: string; ar: string; en: string } | null;
  area: { delegation: string };
  services: { title: string }[];
  estimate: { minMillimes: number; maxMillimes: number | null } | null;
  finalPriceMillimes: number | null;
  finalPriceReason: string | null;
};

export type ReceiptAnswer = { receipt: Receipt };

// The two copies of the ticket: the one kept by the client and the one kept by the provider.
export type ReceiptCopy = 'client' | 'provider';

export function receiptPath(bookingId: string): string {
  return `/api/bookings/${encodeURIComponent(bookingId)}/receipt`;
}

// The copy to show first: the one of the person who opens the receipt.
export function defaultCopy(role: string | undefined): ReceiptCopy {
  return role === 'PROVIDER' ? 'provider' : 'client';
}

// Can the receipt be opened? Only for a finished job.
export function hasReceipt(status: string): boolean {
  return status === 'COMPLETED';
}

export type ReceiptRowKey =
  'client' | 'provider' | 'trade' | 'area' | 'services' | 'visit' | 'estimate' | 'final';

// The trade in the language of the app.
export function tradeName(trade: Receipt['trade'], language: 'fr' | 'ar' | 'en'): string | null {
  return trade ? trade[language] : null;
}

// The rows that exist for this receipt, in the order of the ticket. A row without a value is left out
// (no trade, no service, no estimate), so the ticket never shows an empty line.
export function receiptRows(receipt: Receipt): ReceiptRowKey[] {
  const rows: ReceiptRowKey[] = ['client', 'provider'];
  if (receipt.trade) rows.push('trade');
  rows.push('area');
  if (receipt.services.length > 0) rows.push('services');
  rows.push('visit');
  if (receipt.estimate) rows.push('estimate');
  if (receipt.finalPriceMillimes !== null) rows.push('final');
  return rows;
}
