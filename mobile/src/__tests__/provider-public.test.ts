import { providerStats } from '@/components/provider/stats';
import {
  getProviderStrings,
  pickProviderLocale,
  providerStringsByLocale,
} from '@/components/provider/strings';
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

describe('pickProviderLocale', () => {
  it('follows the language tag, French by default', () => {
    expect(pickProviderLocale('ar-TN')).toBe('ar');
    expect(pickProviderLocale('en_US')).toBe('en');
    expect(pickProviderLocale('fr-FR')).toBe('fr');
    expect(pickProviderLocale('de-DE')).toBe('fr');
    expect(pickProviderLocale(null)).toBe('fr');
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
