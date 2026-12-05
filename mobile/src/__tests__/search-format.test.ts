import {
  formatDistance,
  formatPrice,
  formatRating,
  lowestPriceMin,
  providerAccessibilityLabel,
  reviewsLabel,
  summarizeProvider,
} from '@/components/search/format';
import type { ProviderListItem } from '@/components/search/types';

// Intl writes some spaces as no-break spaces: compare with plain spaces.
const plain = (text: string) => text.replaceAll(/\s/g, ' ');

const sami: ProviderListItem = {
  id: 'p1',
  name: 'Sami Trabelsi',
  bio: 'Fuites, chauffe-eau et sanitaires.',
  delegation: 'La Marsa',
  latitude: 36.87,
  longitude: 10.32,
  ratingAvg: 4.9,
  ratingCount: 212,
  categories: [
    { slug: 'plumbing', nameFr: 'Plomberie', nameAr: 'سباكة', nameEn: 'Plumbing', icon: 'water' },
  ],
  services: [
    { id: 's1', title: 'Chauffe-eau', priceMin: 120, priceMax: 200, durationMin: 90 },
    { id: 's2', title: 'Fuite', priceMin: 35, priceMax: null, durationMin: 60 },
    { id: 's3', title: 'Devis', priceMin: null, priceMax: null, durationMin: null },
  ],
  distanceKm: 1.24,
};

describe('lowestPriceMin', () => {
  it('is the lowest priceMin of the services, ignoring the services without a price', () => {
    expect(lowestPriceMin(sami.services)).toBe(35);
  });

  it('is null when no service has a price (or there is no service)', () => {
    expect(lowestPriceMin([])).toBeNull();
    expect(
      lowestPriceMin([{ id: 's', title: 't', priceMin: null, priceMax: 5, durationMin: 1 }]),
    ).toBeNull();
  });
});

describe('formatPrice', () => {
  it('writes whole prices without decimals: 35 DT', () => {
    expect(plain(formatPrice(35, 'fr'))).toBe('35 DT');
  });

  it('writes three decimals when there are some, with a comma in French: 12,500 DT', () => {
    expect(plain(formatPrice(12.5, 'fr'))).toBe('12,500 DT');
    expect(plain(formatPrice(12.5, 'en'))).toBe('12.500 DT');
  });

  it('uses the Arabic currency and Latin digits in Arabic', () => {
    expect(plain(formatPrice(45, 'ar'))).toBe('45 د.ت');
  });

  it('separates the thousands: 1 240 DT', () => {
    expect(plain(formatPrice(1240, 'fr'))).toBe('1 240 DT');
  });
});

describe('formatRating, formatDistance, reviewsLabel', () => {
  it('writes one decimal with the comma of the language', () => {
    expect(formatRating(4.9, 'fr')).toBe('4,9');
    expect(formatRating(5, 'fr')).toBe('5,0');
    expect(formatRating(4.85, 'en')).toBe('4.9');
  });

  it('writes the distance with one decimal: 1,2 km', () => {
    expect(plain(formatDistance(1.24, 'fr'))).toBe('1,2 km');
    expect(plain(formatDistance(4, 'fr'))).toBe('4,0 km');
    expect(plain(formatDistance(2.1, 'ar'))).toBe('2,1 كم');
  });

  it('counts the reviews in French, English and Arabic', () => {
    expect(reviewsLabel(212, 'fr')).toBe('212 avis');
    expect(reviewsLabel(1, 'fr')).toBe('1 avis');
    expect(reviewsLabel(0, 'fr')).toBe('Aucun avis');
    expect(reviewsLabel(1, 'en')).toBe('1 review');
    expect(reviewsLabel(8, 'en')).toBe('8 reviews');
    expect(reviewsLabel(2, 'ar')).toBe('تقييمان');
    expect(reviewsLabel(5, 'ar')).toBe('5 تقييمات');
  });
});

describe('summarizeProvider', () => {
  it('gives what the card shows, from the data of the API only', () => {
    expect(summarizeProvider(sami, 'fr')).toEqual({
      name: 'Sami Trabelsi',
      categorySlug: 'plumbing',
      categoryName: 'Plomberie',
      rating: '4,9',
      reviews: '212 avis',
      isNew: false,
      distance: expect.stringContaining('1,2'),
      price: expect.stringContaining('35'),
      priceFrom: expect.stringMatching(/^À partir de 35/),
      area: 'La Marsa',
      description: 'Fuites, chauffe-eau et sanitaires.',
    });
  });

  it('uses the name of the trade in the language of the app', () => {
    expect(summarizeProvider(sami, 'ar').categoryName).toBe('سباكة');
    expect(summarizeProvider(sami, 'en').categoryName).toBe('Plumbing');
  });

  it('hides what is missing instead of inventing it', () => {
    const bare: ProviderListItem = {
      ...sami,
      bio: '  ',
      delegation: '',
      ratingAvg: 0,
      ratingCount: 0,
      categories: [],
      services: [],
      distanceKm: undefined,
    };
    expect(summarizeProvider(bare, 'fr')).toEqual({
      name: 'Sami Trabelsi',
      categorySlug: null,
      categoryName: null,
      rating: null,
      reviews: null,
      isNew: true,
      distance: null,
      price: null,
      priceFrom: null,
      area: null,
      description: null,
    });
  });
});

describe('providerAccessibilityLabel', () => {
  it('reads the name, trade, rating, reviews, distance, price and area', () => {
    const label = plain(providerAccessibilityLabel(summarizeProvider(sami, 'fr'), 'fr'));
    expect(label).toBe(
      'Sami Trabelsi, Plomberie, Note 4,9 sur 5, 212 avis, 1,2 km, À partir de 35 DT, La Marsa',
    );
  });

  it('says that a provider is new when there is no review', () => {
    const newcomer: ProviderListItem = { ...sami, ratingCount: 0, ratingAvg: 0 };
    expect(providerAccessibilityLabel(summarizeProvider(newcomer, 'en'), 'en')).toContain('New');
  });
});
