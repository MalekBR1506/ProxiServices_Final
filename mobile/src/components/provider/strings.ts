// Texts of the public provider screen in the three languages of the app. There is no i18n setup yet
// (mobile/src/i18n/ is planned), so the texts live in this one file, like the Home screen. When i18n
// lands, each entry becomes a key in fr.json, ar.json, en.json. The Arabic texts should be read by a
// native speaker before release.

import { I18nManager } from 'react-native';

import type { ProviderCategory, ProviderService } from '@/lib/providers';

import type { ReviewSort } from './reviews';

export type ProviderLocale = 'fr' | 'ar' | 'en';

// 'ar-TN' -> 'ar', 'en-US' -> 'en', 'fr-FR' and anything else -> 'fr' (French is the default).
export function pickProviderLocale(tag: string | null | undefined): ProviderLocale {
  const language = (tag ?? '').toLowerCase().split(/[-_]/)[0];
  return language === 'ar' || language === 'en' ? language : 'fr';
}

// The language of the screen. TEMPORARY: the shared language module (`lib/locale.ts`, with the native
// phone-language reading) is in PR #64 and is not in develop yet. When it lands, replace this
// function by its `getAppLocale()` and delete `pickProviderLocale`. Until then an RTL layout means
// Arabic, and otherwise the language of the JS engine is used.
export function getProviderLocale(): ProviderLocale {
  if (I18nManager.isRTL) return 'ar';
  try {
    return pickProviderLocale(Intl.DateTimeFormat().resolvedOptions().locale);
  } catch {
    return 'fr';
  }
}

export type ProviderStrings = {
  back: string;
  loading: string;
  verified: string;
  statReviews: (count: number) => string;
  statNoReview: string;
  statServices: (count: number) => string;
  statFrom: string;
  about: string;
  services: string;
  noPrice: string;
  noServices: string;
  // The share button: label for screen readers (names the provider), the message and the failure text.
  shareLabel: (name: string) => string;
  shareMessage: (name: string, url: string) => string;
  shareFailed: string;
  // The bottom bar: "À partir de" above the lowest price, and the booking button.
  fromLabel: string;
  book: string;
  bookLabel: (name: string) => string;
  reviewsTitle: string;
  noReviews: string;
  noReviewsHint: string;
  // The paginated list of reviews.
  reviewSort: (sort: ReviewSort) => string;
  moreReviews: string;
  reviewsLoading: string;
  reviewsError: string;
  // The reply of the provider under a review: its title, and the button that shows all of a long one.
  replyTitle: string;
  replyReadMore: string;
  replyReadLess: string;
  // "4,7 out of 5" for screen readers, "5 stars" for a bar, and a review date.
  ratingOutOf: (rating: string) => string;
  starsLabel: (stars: number) => string;
  reviewDate: (iso: string) => string;
  loadErrorTitle: string;
  errorNetwork: string;
  errorGeneric: string;
  retry: string;
  notFoundTitle: string;
  notFoundMessage: string;
  notFoundAction: string;
  // A price in DT: "40 DT", "40 – 80 DT", "À partir de 40 DT" or "Prix sur demande"; and a duration, "60 min".
  price: (service: Pick<ProviderService, 'priceMin' | 'priceMax'>) => string;
  amount: (value: number) => string;
  // The average rating with one decimal: 4.67 -> "4.7" (en) / "4,7" (fr, ar).
  rating: (value: number) => string;
  duration: (minutes: number) => string;
  categoryName: (category: ProviderCategory) => string;
};

// 40 -> "40", 40.5 -> "40,5" (French and Arabic write the comma), at most 3 decimals.
function formatNumber(value: number, decimalSeparator: '.' | ','): string {
  const text = String(Number(value.toFixed(3)));
  return decimalSeparator === ',' ? text.replace('.', ',') : text;
}

// The price of a service, from what the provider gave (nothing is invented):
//  - min and max, different:  "40 – 80 DT"        - min and max, equal: "40 DT"
//  - only a min:              "À partir de 40 DT"  - only a max:        "40 DT"
//  - none:                    the "price on request" text
function priceText(
  { priceMin, priceMax }: Pick<ProviderService, 'priceMin' | 'priceMax'>,
  number: (value: number) => string,
  unit: string,
  fromLabel: string,
  noPrice: string,
): string {
  if (priceMin !== null && priceMax !== null) {
    return priceMin === priceMax
      ? `${number(priceMin)} ${unit}`
      : `${number(priceMin)} – ${number(priceMax)} ${unit}`;
  }
  if (priceMin !== null) return `${fromLabel} ${number(priceMin)} ${unit}`;
  if (priceMax !== null) return `${number(priceMax)} ${unit}`;
  return noPrice;
}

// "2026-11-22T11:00:00.000Z" -> "22 nov. 2026" (fr), "Nov 22, 2026" (en), "22 نوفمبر 2026" (ar). Written
// by hand from the UTC date, so it is the same on every phone and does not depend on `Intl`.
// An invalid date gives "".
export function formatReviewDate(
  iso: string,
  months: readonly string[],
  order: 'day-month-year' | 'month-day-year',
): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const day = date.getUTCDate();
  const month = months[date.getUTCMonth()];
  const year = date.getUTCFullYear();
  return order === 'month-day-year' ? `${month} ${day}, ${year}` : `${day} ${month} ${year}`;
}

function make(
  base: Omit<
    ProviderStrings,
    'price' | 'amount' | 'rating' | 'duration' | 'categoryName' | 'reviewDate' | 'fromLabel'
  > & {
    unit: string;
    decimalSeparator: '.' | ',';
    minutes: string;
    from: string;
    name: (category: ProviderCategory) => string;
    months: readonly string[];
    dateOrder: 'day-month-year' | 'month-day-year';
  },
): ProviderStrings {
  const { unit, decimalSeparator, minutes, from, name, months, dateOrder, ...texts } = base;
  const number = (value: number) => formatNumber(value, decimalSeparator);
  const amount = (value: number) => `${number(value)} ${unit}`;
  return {
    ...texts,
    amount,
    fromLabel: from,
    rating: (value) => value.toFixed(1).replace('.', decimalSeparator),
    price: (service) => priceText(service, number, unit, from, texts.noPrice),
    duration: (value) => `${value} ${minutes}`,
    categoryName: name,
    reviewDate: (iso) => formatReviewDate(iso, months, dateOrder),
  };
}

export const providerStringsByLocale: Record<ProviderLocale, ProviderStrings> = {
  fr: make({
    back: 'Retour',
    loading: "Chargement de l'artisan",
    verified: 'Profil vérifié',
    statReviews: () => 'avis',
    statNoReview: 'pas encore d’avis',
    statServices: (count) => (count > 1 ? 'services' : 'service'),
    statFrom: 'à partir de',
    about: 'À propos',
    services: 'Services',
    noPrice: 'Prix sur demande',
    noServices: 'Aucun service pour le moment.',
    book: 'Réserver',
    shareLabel: (name) => `Partager le profil de ${name}`,
    shareMessage: (name, url) => `Découvrez ${name} sur ProxiService : ${url}`,
    shareFailed: 'Impossible de partager pour le moment.',
    bookLabel: (name) => `Réserver ${name}`,
    reviewsTitle: "Ce qu'en disent les voisins",
    noReviews: "Pas encore d'avis",
    noReviewsHint: 'Les avis des clients apparaîtront ici après les premières interventions.',
    reviewSort: (sort) =>
      ({ recent: 'Plus récents', best: 'Meilleures notes', worst: 'Moins bonnes' })[sort],
    moreReviews: 'Voir plus',
    reviewsLoading: 'Chargement des avis',
    reviewsError: 'Impossible de charger les avis.',
    replyTitle: "Réponse de l'artisan",
    replyReadMore: 'Lire la suite',
    replyReadLess: 'Réduire',
    ratingOutOf: (rating) => `${rating} sur 5`,
    starsLabel: (stars) => (stars > 1 ? `${stars} étoiles` : `${stars} étoile`),
    months: [
      'janv.',
      'févr.',
      'mars',
      'avr.',
      'mai',
      'juin',
      'juil.',
      'août',
      'sept.',
      'oct.',
      'nov.',
      'déc.',
    ],
    dateOrder: 'day-month-year',
    loadErrorTitle: 'Chargement impossible',
    errorNetwork: 'Impossible de joindre le serveur. Vérifiez votre connexion.',
    errorGeneric: 'Une erreur est survenue.',
    retry: 'Réessayer',
    notFoundTitle: 'Artisan introuvable',
    notFoundMessage: 'Ce profil n’existe pas ou n’est plus disponible.',
    notFoundAction: 'Retour',
    unit: 'DT',
    decimalSeparator: ',',
    minutes: 'min',
    from: 'À partir de',
    name: (category) => category.nameFr,
  }),
  en: make({
    back: 'Back',
    loading: 'Loading the craftsman',
    verified: 'Verified profile',
    statReviews: (count) => (count === 1 ? 'review' : 'reviews'),
    statNoReview: 'no review yet',
    statServices: (count) => (count === 1 ? 'service' : 'services'),
    statFrom: 'starting at',
    about: 'About',
    services: 'Services',
    noPrice: 'Price on request',
    noServices: 'No services yet.',
    book: 'Book',
    shareLabel: (name) => `Share the profile of ${name}`,
    shareMessage: (name, url) => `Check out ${name} on ProxiService: ${url}`,
    shareFailed: 'Could not share right now.',
    bookLabel: (name) => `Book ${name}`,
    reviewsTitle: 'What neighbours say',
    noReviews: 'No reviews yet',
    noReviewsHint: 'Client reviews will appear here after the first jobs.',
    reviewSort: (sort) =>
      ({ recent: 'Newest', best: 'Highest rated', worst: 'Lowest rated' })[sort],
    moreReviews: 'See more',
    reviewsLoading: 'Loading the reviews',
    reviewsError: 'The reviews could not be loaded.',
    replyTitle: 'Reply from the tradesperson',
    replyReadMore: 'Read more',
    replyReadLess: 'Show less',
    ratingOutOf: (rating) => `${rating} out of 5`,
    starsLabel: (stars) => (stars === 1 ? '1 star' : `${stars} stars`),
    months: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
    dateOrder: 'month-day-year',
    loadErrorTitle: 'Could not load',
    errorNetwork: 'Could not reach the server. Check your connection.',
    errorGeneric: 'Something went wrong.',
    retry: 'Try again',
    notFoundTitle: 'Craftsman not found',
    notFoundMessage: 'This profile does not exist or is no longer available.',
    notFoundAction: 'Go back',
    unit: 'DT',
    decimalSeparator: '.',
    minutes: 'min',
    from: 'From',
    name: (category) => category.nameEn,
  }),
  ar: make({
    back: 'رجوع',
    loading: 'جارٍ تحميل الحرفي',
    verified: 'ملف موثّق',
    statReviews: (count) =>
      count === 1 ? 'تقييم' : count === 2 ? 'تقييمان' : count <= 10 ? 'تقييمات' : 'تقييمًا',
    statNoReview: 'لا توجد تقييمات بعد',
    statServices: (count) =>
      count === 1 ? 'خدمة' : count === 2 ? 'خدمتان' : count <= 10 ? 'خدمات' : 'خدمة',
    statFrom: 'ابتداءً من',
    about: 'نبذة',
    services: 'الخدمات',
    noPrice: 'السعر عند الطلب',
    noServices: 'لا توجد خدمات حاليًا.',
    book: 'احجز',
    shareLabel: (name) => `مشاركة ملف ${name}`,
    shareMessage: (name, url) => `اكتشف ${name} على ProxiService: ${url}`,
    shareFailed: 'تعذّرت المشاركة حاليًا.',
    bookLabel: (name) => `احجز ${name}`,
    reviewsTitle: 'ماذا يقول الجيران',
    noReviews: 'لا توجد تقييمات بعد',
    noReviewsHint: 'ستظهر تقييمات العملاء هنا بعد الخدمات الأولى.',
    reviewSort: (sort) =>
      ({ recent: 'الأحدث', best: 'الأعلى تقييمًا', worst: 'الأقل تقييمًا' })[sort],
    moreReviews: 'عرض المزيد',
    reviewsLoading: 'جارٍ تحميل التقييمات',
    reviewsError: 'تعذّر تحميل التقييمات.',
    replyTitle: 'رد الحرفي',
    replyReadMore: 'قراءة المزيد',
    replyReadLess: 'عرض أقل',
    ratingOutOf: (rating) => `${rating} من 5`,
    starsLabel: (stars) => (stars === 1 ? 'نجمة واحدة' : stars === 2 ? 'نجمتان' : `${stars} نجوم`),
    months: [
      'جانفي',
      'فيفري',
      'مارس',
      'أفريل',
      'ماي',
      'جوان',
      'جويلية',
      'أوت',
      'سبتمبر',
      'أكتوبر',
      'نوفمبر',
      'ديسمبر',
    ],
    dateOrder: 'day-month-year',
    loadErrorTitle: 'تعذّر التحميل',
    errorNetwork: 'تعذّر الاتصال بالخادم. تحقّق من اتصالك.',
    errorGeneric: 'حدث خطأ ما.',
    retry: 'إعادة المحاولة',
    notFoundTitle: 'الحرفي غير موجود',
    notFoundMessage: 'هذا الملف غير موجود أو لم يعد متاحًا.',
    notFoundAction: 'رجوع',
    unit: 'د.ت',
    decimalSeparator: ',',
    minutes: 'دقيقة',
    from: 'ابتداءً من',
    name: (category) => category.nameAr,
  }),
};

export function getProviderStrings(locale: ProviderLocale = getProviderLocale()): ProviderStrings {
  return providerStringsByLocale[locale];
}
