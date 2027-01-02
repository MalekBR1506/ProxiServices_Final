import type { AdminProvider } from '@/lib/admin-providers';
import {
  ALL,
  filterProviders,
  filterReports,
  isFiltering,
  normalize,
  REPORT_REASONS,
  tradeOptions,
} from '@/lib/admin-search';
import type { AdminReport } from '@/lib/reports';
import ar from '@/i18n/ar.json';
import en from '@/i18n/en.json';
import fr from '@/i18n/fr.json';

// The search and the filters of the admin lists.

const plumbing = { slug: 'plumbing', nameFr: 'Plomberie', nameAr: 'سباكة', nameEn: 'Plumbing' };
const electricity = {
  slug: 'electricity',
  nameFr: 'Électricité',
  nameAr: 'كهرباء',
  nameEn: 'Electricity',
};

const provider = (id: string, extra: Partial<AdminProvider> = {}): AdminProvider => ({
  id,
  name: 'Sami Trabelsi',
  email: 'sami@proxiservice.tn',
  phone: '+21698765432',
  delegation: 'Ben Arous',
  bio: '',
  categories: [plumbing],
  servicesCount: 1,
  ratingAvg: 0,
  ratingCount: 0,
  status: 'PENDING',
  registeredAt: '2026-12-04T09:30:00.000Z',
  ...extra,
});

const report = (id: string, extra: Partial<AdminReport> = {}): AdminReport => ({
  id,
  reason: 'NO_SHOW',
  description: "L'artisan n'est pas venu au rendez-vous.",
  status: 'OPEN',
  adminNote: null,
  resolvedAt: null,
  createdAt: '2026-12-10T09:00:00.000Z',
  updatedAt: '2026-12-10T09:00:00.000Z',
  reporter: { id: 'c1', name: 'Leila Karoui' },
  booking: {
    id: 'cmbooking0004f2a',
    number: 'DPN-26-000123',
    status: 'ACCEPTED',
    scheduledAt: '2026-12-09T09:00:00.000Z',
    client: { id: 'c1', name: 'Leila Karoui' },
    provider: { id: 'p1', name: 'Sami Trabelsi' },
  },
  ...extra,
});

describe('normalize', () => {
  it('drops accents, case and extra spaces', () => {
    expect(normalize('  Électricité   Ben-Arous ')).toBe('electricite ben-arous');
  });
});

describe('filterProviders', () => {
  const items = [
    provider('a'),
    provider('b', {
      name: 'Nour Haddad',
      email: 'nour@proxiservice.tn',
      delegation: 'Ariana',
      categories: [electricity],
    }),
  ];

  it('keeps every provider for an empty search and no trade', () => {
    expect(filterProviders(items, '  ', ALL)).toHaveLength(2);
  });

  it('finds a name, an e-mail, a phone, a delegation or a trade, without accents or case', () => {
    expect(filterProviders(items, 'nour', ALL).map((item) => item.id)).toEqual(['b']);
    expect(filterProviders(items, 'SAMI@', ALL).map((item) => item.id)).toEqual(['a']);
    expect(filterProviders(items, '98765', ALL)).toHaveLength(2);
    expect(filterProviders(items, 'ariana', ALL).map((item) => item.id)).toEqual(['b']);
    expect(filterProviders(items, 'electricite', ALL).map((item) => item.id)).toEqual(['b']);
    expect(filterProviders(items, 'سباكة', ALL).map((item) => item.id)).toEqual(['a']);
  });

  it('needs every word of the search', () => {
    expect(filterProviders(items, 'sami ariana', ALL)).toEqual([]);
  });

  it('keeps only the chosen trade', () => {
    expect(filterProviders(items, '', 'electricity').map((item) => item.id)).toEqual(['b']);
  });

  it('lists the trades once, sorted by name in the language of the app', () => {
    expect(tradeOptions([...items, provider('c')], 'en')).toEqual([
      { value: 'electricity', label: 'Electricity' },
      { value: 'plumbing', label: 'Plumbing' },
    ]);
  });
});

describe('filterReports', () => {
  const items = [
    report('r1'),
    report('r2', {
      reason: 'PRICE',
      description: 'Le prix a doublé.',
      reporter: { id: 'p2', name: 'Karim Ben Salah' },
      booking: {
        id: 'cmbooking0000998',
        number: 'DPN-26-000456',
        status: 'COMPLETED',
        scheduledAt: '2026-12-08T09:00:00.000Z',
        client: { id: 'c2', name: 'Amel Jlassi' },
        provider: { id: 'p2', name: 'Karim Ben Salah' },
      },
    }),
  ];

  it('finds the people, the description and the end of the booking id', () => {
    expect(filterReports(items, 'amel', ALL).map((item) => item.id)).toEqual(['r2']);
    expect(filterReports(items, 'pas venu', ALL).map((item) => item.id)).toEqual(['r1']);
    expect(filterReports(items, '4f2a', ALL).map((item) => item.id)).toEqual(['r1']);
  });

  it('finds a report by the number of its booking, in any case', () => {
    expect(filterReports(items, 'DPN-26-000456', ALL).map((item) => item.id)).toEqual(['r2']);
    expect(filterReports(items, 'dpn-26-000123', ALL).map((item) => item.id)).toEqual(['r1']);
    expect(filterReports(items, 'DPN-26', ALL)).toHaveLength(2);
  });

  it('keeps only the chosen reason', () => {
    expect(filterReports(items, '', 'PRICE').map((item) => item.id)).toEqual(['r2']);
  });
});

describe('isFiltering', () => {
  it('is on with a search or a filter', () => {
    expect(isFiltering('', ALL)).toBe(false);
    expect(isFiltering('  ', ALL)).toBe(false);
    expect(isFiltering('sami', ALL)).toBe(true);
    expect(isFiltering('', 'PRICE')).toBe(true);
  });
});

describe('the texts', () => {
  it.each([
    ['fr', fr],
    ['en', en],
    ['ar', ar],
  ])('names every reason in %s', (_language, texts) => {
    for (const reason of REPORT_REASONS) expect(texts.admin.search.reasons[reason]).not.toBe('');
  });
});
