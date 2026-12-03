// French texts of the home screen. There is no i18n setup yet (mobile/src/i18n/ is planned), so the
// texts live in this one file. When i18n lands, each entry becomes a key in fr.json, ar.json, en.json.

import type { AppLocale } from '@/lib/locale';

export const HOME_LOCALE = 'fr-FR';

export const homeStrings = {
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
} as const;

// Texts of the trades rail in the three languages of the app. The count has one text per plural form
// ({n} is the number): French and English only tell 0, 1 and the rest, Arabic also has 2 and 3 to 10.
// The Arabic texts should be read by a native speaker before release.
export type PluralForm = 'zero' | 'one' | 'two' | 'few' | 'other';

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
