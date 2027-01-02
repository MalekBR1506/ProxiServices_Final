import type { AppLocale, PluralForm } from '@/lib/locale';

// Texts of the provider cards and of the "Le savoir-faire du quartier" rail, in the three languages
// of the app ({n}, {price}, {rating} are replaced). The Arabic texts should be read by a native
// speaker before release.
export type SearchStrings = {
  newProvider: string;
  priceFrom: string;
  currency: string;
  km: string;
  ratingLabel: string;
  // The screen reader hint of a provider card or row: what the tap does.
  openHint: string;
  reviews: Record<PluralForm, string>;
  rail: { title: string; loading: string; error: string; retry: string; empty: string };
};

export const searchStrings: Record<AppLocale, SearchStrings> = {
  fr: {
    newProvider: 'Nouveau',
    priceFrom: 'À partir de {price}',
    currency: 'DT',
    km: 'km',
    ratingLabel: 'Note {rating} sur 5',
    openHint: 'Ouvre la page de l’artisan',
    reviews: {
      zero: 'Aucun avis',
      one: '1 avis',
      two: '{n} avis',
      few: '{n} avis',
      other: '{n} avis',
    },
    rail: {
      title: 'Le savoir-faire du quartier',
      loading: 'Chargement des artisans',
      error: 'Impossible de charger les artisans.',
      retry: 'Réessayer',
      empty: 'Aucun artisan pour le moment.',
    },
  },
  en: {
    newProvider: 'New',
    priceFrom: 'From {price}',
    currency: 'DT',
    km: 'km',
    ratingLabel: 'Rated {rating} out of 5',
    openHint: 'Opens the artisan’s page',
    reviews: {
      zero: 'No reviews',
      one: '1 review',
      two: '{n} reviews',
      few: '{n} reviews',
      other: '{n} reviews',
    },
    rail: {
      title: 'Neighbourhood craftsmanship',
      loading: 'Loading artisans',
      error: 'Could not load the artisans.',
      retry: 'Try again',
      empty: 'No artisans yet.',
    },
  },
  ar: {
    newProvider: 'جديد',
    priceFrom: 'ابتداءً من {price}',
    currency: 'د.ت',
    km: 'كم',
    ratingLabel: 'التقييم {rating} من 5',
    openHint: 'يفتح صفحة الحرفي',
    reviews: {
      zero: 'لا تقييمات',
      one: 'تقييم واحد',
      two: 'تقييمان',
      few: '{n} تقييمات',
      other: '{n} تقييمًا',
    },
    rail: {
      title: 'خبرة الحي',
      loading: 'جارٍ تحميل الحرفيين',
      error: 'تعذّر تحميل الحرفيين.',
      retry: 'إعادة المحاولة',
      empty: 'لا يوجد حرفيون حاليًا.',
    },
  },
};
