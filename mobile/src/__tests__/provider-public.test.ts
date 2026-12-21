import { bookingHref, canBook, dockPrice } from '@/components/provider/booking';
import { providerPath, shareContent, shareProvider } from '@/components/provider/share';
import { ratingBars } from '@/components/provider/ratings';
import { providerStats } from '@/components/provider/stats';
import {
  formatReviewDate,
  getProviderLocale,
  getProviderStrings,
  providerStringsByLocale,
} from '@/components/provider/strings';
import i18n from '@/i18n';
import { ApiError, configureApi } from '@/lib/api';
import { fetchProvider, lowestPrice, type PublicProvider } from '@/lib/providers';

const fetchMock = jest.fn();

beforeEach(() => {
  fetchMock.mockReset();
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  process.env.EXPO_PUBLIC_API_URL = 'http://192.168.1.20:3000';
  configureApi({ getToken: () => null, onUnauthorized: jest.fn() });
});

afterAll(() => {
  delete process.env.EXPO_PUBLIC_API_URL;
  configureApi(null);
});

function provider(over: Partial<PublicProvider> = {}): PublicProvider {
  return {
    id: 'profile-1',
    name: 'Sami Trabelsi',
    bio: 'Plombier depuis 10 ans.',
    delegation: 'Ben Arous',
    latitude: 36.7517,
    longitude: 10.2245,
    ratingAvg: 4.67,
    ratingCount: 3,
    categories: [
      {
        slug: 'plumbing',
        nameFr: 'Plomberie',
        nameAr: 'سباكة',
        nameEn: 'Plumbing',
        icon: 'droplet',
      },
    ],
    services: [
      {
        id: 's1',
        title: 'Fuite',
        description: 'Fuite sous évier.',
        priceMin: 40,
        priceMax: 80,
        durationMin: 60,
      },
      {
        id: 's2',
        title: 'Robinet',
        description: '',
        priceMin: 25.5,
        priceMax: null,
        durationMin: null,
      },
    ],
    ratingBreakdown: [
      { stars: 5, count: 2 },
      { stars: 4, count: 1 },
      { stars: 3, count: 0 },
      { stars: 2, count: 0 },
      { stars: 1, count: 0 },
    ],
    reviews: [
      {
        id: 'r1',
        rating: 5,
        comment: 'Très bien.',
        authorName: 'Leila',
        createdAt: '2026-11-22T11:00:00.000Z',
      },
    ],
    ...over,
  };
}

describe('fetchProvider', () => {
  it('calls GET /api/providers/{id} and answers with the provider', async () => {
    fetchMock.mockResolvedValue({
      status: 200,
      ok: true,
      text: async () => JSON.stringify(provider()),
    });

    const result = await fetchProvider('profile-1');

    expect(fetchMock.mock.calls[0][0]).toBe('http://192.168.1.20:3000/api/providers/profile-1');
    expect(fetchMock.mock.calls[0][1].method).toBe('GET');
    expect(result.name).toBe('Sami Trabelsi');
  });

  it('encodes the id, so a strange id can not change the path', async () => {
    fetchMock.mockResolvedValue({ status: 200, ok: true, text: async () => '{}' });

    await fetchProvider('a/b?c');

    expect(fetchMock.mock.calls[0][0]).toBe('http://192.168.1.20:3000/api/providers/a%2Fb%3Fc');
  });

  it('rejects with an ApiError of status 404 for an unknown provider', async () => {
    fetchMock.mockResolvedValue({
      status: 404,
      ok: false,
      text: async () =>
        JSON.stringify({ error: { code: 'NOT_FOUND', message: 'Provider not found.' } }),
    });

    const error = await fetchProvider('nope').catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(404);
    expect((error as ApiError).code).toBe('NOT_FOUND');
  });
});

describe('lowestPrice', () => {
  it('is the smallest priceMin, ignoring services without one', () => {
    expect(lowestPrice(provider().services)).toBe(25.5);
  });

  it('is null when no service has a priceMin', () => {
    expect(
      lowestPrice([
        { id: 'x', title: 'x', description: '', priceMin: null, priceMax: 10, durationMin: null },
      ]),
    ).toBeNull();
    expect(lowestPrice([])).toBeNull();
  });
});

describe('getProviderLocale', () => {
  afterEach(async () => {
    await i18n.changeLanguage('fr');
  });

  it('follows the language chosen in the app, not the language of the phone', async () => {
    expect(getProviderLocale()).toBe('fr');
    await i18n.changeLanguage('en');
    expect(getProviderLocale()).toBe('en');
    expect(getProviderStrings().back).toBe(getProviderStrings('en').back);
    await i18n.changeLanguage('ar');
    expect(getProviderLocale()).toBe('ar');
  });
});

describe('the texts', () => {
  const { fr, en, ar } = providerStringsByLocale;

  it('has every text in the three languages', () => {
    const keys = Object.keys(fr).sort();
    expect(Object.keys(en).sort()).toEqual(keys);
    expect(Object.keys(ar).sort()).toEqual(keys);
    for (const strings of [fr, en, ar]) {
      for (const [key, value] of Object.entries(strings)) {
        if (typeof value === 'string') expect(value.trim()).not.toBe('');
        else expect(typeof value).toBe('function');
        expect(key).not.toBe('');
      }
    }
  });

  it('writes prices in DT with the decimal of the language', () => {
    expect(fr.amount(40)).toBe('40 DT');
    expect(fr.amount(25.5)).toBe('25,5 DT');
    expect(en.amount(25.5)).toBe('25.5 DT');
    expect(ar.amount(40)).toBe('40 د.ت');
  });

  it('writes a range, a "from" price, and "on request" when there is no price', () => {
    expect(fr.price({ priceMin: 40, priceMax: 80 })).toBe('40 – 80 DT');
    expect(fr.price({ priceMin: 40, priceMax: 40 })).toBe('40 DT');
    expect(fr.price({ priceMin: 40, priceMax: null })).toBe('À partir de 40 DT');
    expect(en.price({ priceMin: null, priceMax: null })).toBe('Price on request');
  });

  it('writes the trade in the language', () => {
    const category = provider().categories[0];
    expect(fr.categoryName(category)).toBe('Plomberie');
    expect(en.categoryName(category)).toBe('Plumbing');
    expect(ar.categoryName(category)).toBe('سباكة');
  });

  it('uses the plural of the language for the reviews', () => {
    expect(en.statReviews(1)).toBe('review');
    expect(en.statReviews(3)).toBe('reviews');
    expect(ar.statReviews(2)).toBe('تقييمان');
    expect(ar.statReviews(5)).toBe('تقييمات');
    expect(ar.statReviews(12)).toBe('تقييمًا');
  });

  it('getProviderStrings answers French for an unknown phone language', () => {
    expect(getProviderStrings('fr')).toBe(fr);
  });
});

describe('the price of a service', () => {
  const { fr, en, ar } = providerStringsByLocale;
  const price = (priceMin: number | null, priceMax: number | null) => ({ priceMin, priceMax });

  it('min and max: "min – max DT", the unit once', () => {
    expect(fr.price(price(40, 80))).toBe('40 – 80 DT');
    expect(fr.price(price(25.5, 60))).toBe('25,5 – 60 DT');
    expect(en.price(price(25.5, 60))).toBe('25.5 – 60 DT');
  });

  it('equal min and max: one price', () => {
    expect(fr.price(price(50, 50))).toBe('50 DT');
  });

  it('only a min: "À partir de X DT"', () => {
    expect(fr.price(price(40, null))).toBe('À partir de 40 DT');
    expect(en.price(price(40, null))).toBe('From 40 DT');
  });

  it('only a max: the price, nothing is invented around it', () => {
    expect(fr.price(price(null, 90))).toBe('90 DT');
  });

  it('no price: the "on request" text, never 0 DT', () => {
    expect(fr.price(price(null, null))).toBe('Prix sur demande');
    expect(en.price(price(null, null))).toBe('Price on request');
    expect(ar.price(price(null, null))).toBe('السعر عند الطلب');
  });

  it('keeps up to 3 decimals and drops useless zeros', () => {
    expect(fr.price(price(12.125, 20))).toBe('12,125 – 20 DT');
    expect(fr.price(price(12.5, 20.0))).toBe('12,5 – 20 DT');
  });

  it('Arabic: Latin digits (Tunisia), decimal comma, the unit "د.ت"', () => {
    expect(ar.price(price(40, 80))).toBe('40 – 80 د.ت');
    expect(ar.price(price(25.5, null))).toBe('ابتداءً من 25,5 د.ت');
  });

  it('the duration is written in minutes in each language', () => {
    expect(fr.duration(60)).toBe('60 min');
    expect(en.duration(45)).toBe('45 min');
    expect(ar.duration(90)).toBe('90 دقيقة');
  });
});

describe('providerStats', () => {
  it('shows the rating, the number of services and the lowest price, from the API data only', () => {
    expect(providerStats(provider(), providerStringsByLocale.fr)).toEqual([
      { value: '4,7', label: '3 avis' },
      { value: '2', label: 'services' },
      { value: '25,5 DT', label: 'à partir de' },
    ]);
  });

  it('shows a dash and "no review yet" when there is no review, and leaves out the price when none', () => {
    const stats = providerStats(
      provider({
        ratingAvg: 0,
        ratingCount: 0,
        services: [
          {
            id: 's1',
            title: 'Fuite',
            description: '',
            priceMin: null,
            priceMax: null,
            durationMin: null,
          },
        ],
      }),
      providerStringsByLocale.en,
    );

    expect(stats).toEqual([
      { value: '–', label: 'no review yet' },
      { value: '1', label: 'service' },
    ]);
  });
});

describe('ratingBars', () => {
  it('gives one bar per star from 5 to 1 with its share of all the reviews', () => {
    const bars = ratingBars(provider().ratingBreakdown);

    expect(bars.map((bar) => bar.stars)).toEqual([5, 4, 3, 2, 1]);
    expect(bars.map((bar) => bar.count)).toEqual([2, 1, 0, 0, 0]);
    expect(bars[0].fraction).toBeCloseTo(2 / 3);
    expect(bars[1].fraction).toBeCloseTo(1 / 3);
    expect(bars.slice(2).every((bar) => bar.fraction === 0)).toBe(true);
  });

  it('the shares add up to 1 when there are reviews', () => {
    const total = ratingBars([
      { stars: 5, count: 7 },
      { stars: 3, count: 2 },
      { stars: 1, count: 1 },
    ]).reduce((sum, bar) => sum + bar.fraction, 0);

    expect(total).toBeCloseTo(1);
  });

  it('puts every bar at 0 without any review, and does not divide by zero', () => {
    const bars = ratingBars([]);

    expect(bars).toHaveLength(5);
    expect(bars.every((bar) => bar.count === 0 && bar.fraction === 0)).toBe(true);
  });

  it('accepts the stars in any order, and treats a missing star as 0', () => {
    const bars = ratingBars([
      { stars: 1, count: 1 },
      { stars: 5, count: 3 },
    ]);

    expect(bars.map((bar) => bar.count)).toEqual([3, 0, 0, 0, 1]);
    expect(bars[0].fraction).toBe(0.75);
  });
});

describe('the review date', () => {
  const { fr, en, ar } = providerStringsByLocale;
  const iso = '2026-11-22T11:00:00.000Z';

  it('is written in the language of the screen', () => {
    expect(fr.reviewDate(iso)).toBe('22 nov. 2026');
    expect(en.reviewDate(iso)).toBe('Nov 22, 2026');
    expect(ar.reviewDate(iso)).toBe('22 نوفمبر 2026');
  });

  it('uses the UTC day, so it is the same on every phone', () => {
    expect(fr.reviewDate('2026-01-01T00:30:00.000Z')).toBe('1 janv. 2026');
    expect(fr.reviewDate('2026-12-31T23:59:00.000Z')).toBe('31 déc. 2026');
  });

  it('is empty for a date that is not valid', () => {
    expect(fr.reviewDate('not a date')).toBe('');
    expect(formatReviewDate('', ['x'], 'day-month-year')).toBe('');
  });

  it('has twelve month names in each language', () => {
    for (const strings of [fr, en, ar]) {
      const names = Array.from({ length: 12 }, (_unused, month) =>
        strings.reviewDate(new Date(Date.UTC(2026, month, 15)).toISOString()),
      );
      expect(new Set(names).size).toBe(12);
    }
  });
});

describe('the review texts', () => {
  const { fr, en, ar } = providerStringsByLocale;

  it('reads the rating and the stars of a bar', () => {
    expect(fr.ratingOutOf('4,7')).toBe('4,7 sur 5');
    expect(en.ratingOutOf('4.7')).toBe('4.7 out of 5');
    expect(fr.starsLabel(1)).toBe('1 étoile');
    expect(fr.starsLabel(4)).toBe('4 étoiles');
    expect(ar.starsLabel(2)).toBe('نجمتان');
  });

  it('has a message for a provider without review', () => {
    for (const strings of [fr, en, ar]) {
      expect(strings.noReviews.trim()).not.toBe('');
      expect(strings.noReviewsHint.trim()).not.toBe('');
    }
  });
});

describe('canBook', () => {
  it('only a client books', () => {
    expect(canBook('CLIENT')).toBe(true);
    expect(canBook('PROVIDER')).toBe(false);
    expect(canBook('ADMIN')).toBe(false);
  });

  it('nobody books when no one is logged in', () => {
    expect(canBook(null)).toBe(false);
    expect(canBook(undefined)).toBe(false);
  });
});

describe('dockPrice (the bottom bar)', () => {
  const { fr, en, ar } = providerStringsByLocale;

  it('is "À partir de" and the lowest priceMin of the services', () => {
    expect(dockPrice(provider(), fr)).toEqual({ label: 'À partir de', value: '25,5 DT' });
    expect(dockPrice(provider(), en)).toEqual({ label: 'From', value: '25.5 DT' });
    expect(dockPrice(provider(), ar)).toEqual({ label: 'ابتداءً من', value: '25,5 د.ت' });
  });

  it('ignores services without a priceMin', () => {
    const services = [
      { id: 'a', title: 'A', description: '', priceMin: null, priceMax: 5, durationMin: null },
      { id: 'b', title: 'B', description: '', priceMin: 90, priceMax: null, durationMin: null },
    ];

    expect(dockPrice({ services }, fr)?.value).toBe('90 DT');
  });

  it('is null when no service has a price: nothing is made up', () => {
    const services = [
      { id: 'a', title: 'A', description: '', priceMin: null, priceMax: null, durationMin: null },
    ];

    expect(dockPrice({ services }, fr)).toBeNull();
    expect(dockPrice({ services: [] }, fr)).toBeNull();
  });
});

describe('bookingHref', () => {
  it('opens /booking/new with the id of the provider profile', () => {
    expect(bookingHref('profile-1')).toEqual({
      pathname: '/booking/new',
      params: { providerId: 'profile-1' },
    });
  });
});

describe('the booking button texts', () => {
  it('says Réserver, Book and احجز, and names the provider for screen readers', () => {
    const { fr, en, ar } = providerStringsByLocale;

    expect([fr.book, en.book, ar.book]).toEqual(['Réserver', 'Book', 'احجز']);
    expect(fr.bookLabel('Sami Trabelsi')).toBe('Réserver Sami Trabelsi');
    expect(en.bookLabel('Sami Trabelsi')).toBe('Book Sami Trabelsi');
    expect(ar.bookLabel('Sami')).toContain('Sami');
  });
});

describe('sharing a provider', () => {
  const { fr, en, ar } = providerStringsByLocale;
  const url = 'exp://192.168.1.20:8081/--/provider/seed-profile-02';

  it('puts the name and the link in the message, and the name as the title', () => {
    const content = shareContent({ name: 'Sami Trabelsi' }, url, fr);

    expect(content.title).toBe('Sami Trabelsi');
    expect(content.message).toBe(`Découvrez Sami Trabelsi sur ProxiService : ${url}`);
    expect(shareContent({ name: 'Sami' }, url, en).message).toBe(
      `Check out Sami on ProxiService: ${url}`,
    );
    expect(shareContent({ name: 'Sami' }, url, ar).message).toContain(url);
  });

  it('builds the path of the screen from the id, encoded', () => {
    expect(providerPath('seed-profile-02')).toBe('/provider/seed-profile-02');
    expect(providerPath('a/b?c')).toBe('/provider/a%2Fb%3Fc');
  });

  it('names the provider for screen readers, in each language', () => {
    expect(fr.shareLabel('Sami')).toBe('Partager le profil de Sami');
    expect(en.shareLabel('Sami')).toBe('Share the profile of Sami');
    expect(ar.shareLabel('Sami')).toContain('Sami');
  });

  it('answers "shared" when the person shares', async () => {
    const share = jest.fn().mockResolvedValue({ action: 'sharedAction' });
    const content = { message: 'm', title: 't' };

    await expect(shareProvider(share, content)).resolves.toBe('shared');
    expect(share).toHaveBeenCalledWith(content);
  });

  it('answers "shared" when the platform gives no action (Android)', async () => {
    const share = jest.fn().mockResolvedValue({});

    await expect(shareProvider(share, { message: 'm', title: 't' })).resolves.toBe('shared');
  });

  it('answers "dismissed", not an error, when the sheet is closed', async () => {
    const share = jest.fn().mockResolvedValue({ action: 'dismissedAction' });

    await expect(shareProvider(share, { message: 'm', title: 't' })).resolves.toBe('dismissed');
  });

  it('answers "failed" instead of throwing when the sheet can not open', async () => {
    const share = jest.fn().mockRejectedValue(new Error('no sheet'));

    await expect(shareProvider(share, { message: 'm', title: 't' })).resolves.toBe('failed');
  });
});
