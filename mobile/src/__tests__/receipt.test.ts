import {
  defaultCopy,
  hasReceipt,
  receiptPath,
  receiptRows,
  tradeName,
  type Receipt,
} from '@/lib/receipt';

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

describe('the receipt helpers', () => {
  it('builds the path', () => {
    expect(receiptPath('a b')).toBe('/api/bookings/a%20b/receipt');
  });

  it('opens the copy of the person who looks', () => {
    expect(defaultCopy('PROVIDER')).toBe('provider');
    expect(defaultCopy('CLIENT')).toBe('client');
    expect(defaultCopy(undefined)).toBe('client');
  });

  it('exists only for a finished job', () => {
    expect(hasReceipt('COMPLETED')).toBe(true);
    for (const status of ['PENDING', 'ACCEPTED', 'IN_PROGRESS', 'DECLINED', 'CANCELLED']) {
      expect(hasReceipt(status)).toBe(false);
    }
  });

  it('gives the trade in the language, or null', () => {
    expect(tradeName(receipt.trade, 'ar')).toBe('سباكة');
    expect(tradeName(receipt.trade, 'en')).toBe('Plumbing');
    expect(tradeName(null, 'fr')).toBeNull();
  });

  it('shows every row of a full receipt, in order', () => {
    expect(receiptRows(receipt)).toEqual([
      'client',
      'provider',
      'trade',
      'area',
      'services',
      'visit',
      'estimate',
      'final',
    ]);
  });

  it('leaves out the rows without a value', () => {
    const bare: Receipt = {
      ...receipt,
      trade: null,
      services: [],
      estimate: null,
      finalPriceMillimes: null,
    };
    expect(receiptRows(bare)).toEqual(['client', 'provider', 'area', 'visit']);
  });
});
