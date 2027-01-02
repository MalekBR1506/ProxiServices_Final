// Texts of the home screen in the three languages of the app. There is no i18n setup yet
// (mobile/src/i18n/ is planned), so the texts live in this one file. When i18n lands, each entry
// becomes a key in fr.json, ar.json, en.json. The Arabic texts should be read by a native speaker
// before release.

import { getAppLocale, type AppLocale, type PluralForm } from '@/lib/locale';

export type HomeStrings = {
  greeting: string;
  headlineLines: readonly [string, string];
  findCraftsman: string;
  findCraftsmanHint: string;
  logo: string;
  locationLabel: string;
  assistantTitle: string;
  assistantSubtitle: string;
  assistantHint: string;
  assistantSoon: string;
  trustTitle: string;
  trustLead: string;
  // Three promises of the trust section. They are sentences, never numbers: the app does not show
  // figures it cannot count. They only say what the app really does: an admin approves every
  // provider before search lists them, and only the client of a completed booking can review.
  // Nobody checks an identity document or a diploma.
  trustIdentity: string;
  trustReviews: string;
  trustPrice: string;
};

export const homeStringsByLocale: Record<AppLocale, HomeStrings> = {
  fr: {
    greeting: 'Bonjour',
    headlineLines: ['Des mains sûres', 'pour votre maison.'],
    findCraftsman: 'Trouver un artisan',
    findCraftsmanHint: "Ouvre l'onglet Chercher",
    logo: 'ProxiService',
    locationLabel: 'Votre zone',
    assistantTitle: "Qu'est-ce qui ne va pas ?",
    assistantSubtitle: "Décrivez-le, on trouve l'artisan",
    assistantHint: "Ouvre l'assistant",
    // Placeholder until the assistant screen exists (Malek's M10).
    assistantSoon: "L'assistant arrive bientôt.",
    trustTitle: 'Vérifiés un par un.',
    trustLead:
      "Chaque artisan est approuvé par notre équipe avant d'apparaître. Seul un client dont la mission est terminée peut laisser un avis. Le prix est annoncé avant la visite.",
    trustIdentity: 'Artisans approuvés un par un',
    trustReviews: 'Avis de vrais clients',
    trustPrice: 'Prix annoncé avant la visite',
  },
  en: {
    greeting: 'Hello',
    headlineLines: ['Safe hands', 'for your home.'],
    findCraftsman: 'Find an artisan',
    findCraftsmanHint: 'Opens the Search tab',
    logo: 'ProxiService',
    locationLabel: 'Your area',
    assistantTitle: "What's wrong?",
    assistantSubtitle: 'Describe it, we find the artisan',
    assistantHint: 'Opens the assistant',
    assistantSoon: 'The assistant is coming soon.',
    trustTitle: 'Checked one by one.',
    trustLead:
      'Each artisan is approved by our team before being listed. Only a client whose job is finished can leave a review. The price is announced before the visit.',
    trustIdentity: 'Artisans approved one by one',
    trustReviews: 'Reviews from real clients',
    trustPrice: 'Price announced before the visit',
  },
  ar: {
    greeting: 'مرحبًا',
    headlineLines: ['أيادٍ أمينة', 'لمنزلك.'],
    findCraftsman: 'ابحث عن حرفي',
    findCraftsmanHint: 'يفتح تبويب البحث',
    logo: 'ProxiService',
    locationLabel: 'منطقتك',
    assistantTitle: 'ما المشكلة؟',
    assistantSubtitle: 'صِفها لنا وسنجد لك الحرفي',
    assistantHint: 'يفتح المساعد',
    assistantSoon: 'المساعد قريبًا.',
    trustTitle: 'تم التحقق منهم واحدًا واحدًا.',
    trustLead:
      'يوافق فريقنا على كل حرفي قبل ظهوره. ولا يترك تقييمًا إلا عميل انتهت مهمته. ويُعلَن السعر قبل الزيارة.',
    trustIdentity: 'حرفيون مقبولون واحدًا واحدًا',
    trustReviews: 'تقييمات من عملاء حقيقيين',
    trustPrice: 'السعر معلن قبل الزيارة',
  },
};

// The texts of the home screen for a language (the language of the phone by default).
export function getHomeStrings(locale: AppLocale = getAppLocale()): HomeStrings {
  return homeStringsByLocale[locale];
}

// Texts of the trades rail in the three languages of the app. The count has one text per plural form
// ({n} is the number): French and English only tell 0, 1 and the rest, Arabic also has 2 and 3 to 10.
// The Arabic texts should be read by a native speaker before release.
export type TradesStrings = {
  title: string;
  count: Record<PluralForm, string>;
  loading: string;
  error: string;
  retry: string;
  empty: string;
};

export const tradesStrings: Record<AppLocale, TradesStrings> = {
  fr: {
    title: 'Métiers',
    count: {
      zero: 'Aucun artisan proche',
      one: '1 artisan proche',
      two: '{n} artisans proches',
      few: '{n} artisans proches',
      other: '{n} artisans proches',
    },
    loading: 'Chargement des métiers',
    error: 'Impossible de charger les métiers.',
    retry: 'Réessayer',
    empty: 'Aucun métier pour le moment.',
  },
  en: {
    title: 'Trades',
    count: {
      zero: 'No artisans nearby',
      one: '1 artisan nearby',
      two: '{n} artisans nearby',
      few: '{n} artisans nearby',
      other: '{n} artisans nearby',
    },
    loading: 'Loading trades',
    error: 'Could not load the trades.',
    retry: 'Try again',
    empty: 'No trades yet.',
  },
  ar: {
    title: 'المهن',
    count: {
      zero: 'لا يوجد حرفيون قريبون',
      one: 'حرفي واحد قريب',
      two: 'حرفيان قريبان',
      few: '{n} حرفيين قريبين',
      other: '{n} حرفيًا قريبًا',
    },
    loading: 'جارٍ تحميل المهن',
    error: 'تعذّر تحميل المهن.',
    retry: 'إعادة المحاولة',
    empty: 'لا توجد مهن حاليًا.',
  },
};
