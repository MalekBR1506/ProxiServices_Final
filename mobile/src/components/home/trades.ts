import type { AppLocale } from '@/lib/locale';

import { tradesStrings, type PluralForm } from './strings';

// A category as GET /api/categories sends it (docs/api-contract.md, "Categories").
export type Category = Readonly<{
  id: string;
  slug: string;
  nameFr: string;
  nameAr: string;
  nameEn: string;
  icon: string;
  providerCount: number;
}>;

// The name of the trade in the language of the app.
export function categoryName(category: Category, locale: AppLocale): string {
  if (locale === 'ar') return category.nameAr;
  if (locale === 'en') return category.nameEn;
  return category.nameFr;
}

export function pluralForm(count: number, locale: AppLocale): PluralForm {
  if (count === 0) return 'zero';
  if (count === 1) return 'one';
  if (locale === 'ar') {
    if (count === 2) return 'two';
    const lastTwo = count % 100;
    if (lastTwo >= 3 && lastTwo <= 10) return 'few';
  }
  return 'other';
}

// "12 artisans proches", "1 artisan proche", "Aucun artisan proche" (and the same in Arabic, English).
export function providerCountLabel(count: number, locale: AppLocale): string {
  const template = tradesStrings[locale].count[pluralForm(count, locale)];
  return template.replace('{n}', String(count));
}
