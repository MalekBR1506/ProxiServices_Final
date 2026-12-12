// Texts of the home screen in the three languages of the app. There is no i18n setup yet
// (mobile/src/i18n/ is planned), so the texts live in this one file. When i18n lands, each entry
// becomes a key in fr.json, ar.json, en.json. The Arabic texts should be read by a native speaker
// before release.

import { getAppLocale, type AppLocale, type PluralForm } from '@/lib/locale';

// The locale used to write the numbers of the home screen (1240 -> "1 240" in French).
export const HOME_LOCALE = 'fr-FR';
export const HOME_NUMBER_LOCALES: Record<AppLocale, string> = {
  fr: 'fr-FR',
  en: 'en-US',
  ar: 'ar-TN',
};

export type HomeStrings = {
  greetingMorning: string;
  greetingEvening: string;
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
  trustVerified: string;
  trustRating: string;
  trustResponse: string;
};

export const homeStringsByLocale: Record<AppLocale, HomeStrings> = {
  fr: {
    greetingMorning: 'Bonjour',
    greetingEvening: 'Bonsoir',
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
      'Identité, diplômes et avis contrôlés avant la première mission. Le prix est annoncé avant la visite.',
    trustVerified: 'artisans vérifiés',
    trustRating: 'note moyenne',
    trustResponse: 'min pour répondre',
  },
  en: {
    greetingMorning: 'Good morning',
    greetingEvening: 'Good evening',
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
      'Identity, diplomas and reviews are checked before the first job. The price is announced before the visit.',
    trustVerified: 'verified artisans',
    trustRating: 'average rating',
    trustResponse: 'min to reply',
  },
  ar: {
    greetingMorning: 'صباح الخير',
    greetingEvening: 'مساء الخير',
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
    trustLead: 'يتم التحقق من الهوية والشهادات والتقييمات قبل أول مهمة. ويُعلَن السعر قبل الزيارة.',
    trustVerified: 'حرفي موثّق',
    trustRating: 'متوسط التقييم',
    trustResponse: 'دقيقة للرد',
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
