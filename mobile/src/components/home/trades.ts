import { pluralForm, type AppLocale } from '@/lib/locale';

import { tradesStrings } from './strings';

export { pluralForm };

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
export function categoryName(
  category: Pick<Category, 'nameFr' | 'nameAr' | 'nameEn'>,
  locale: AppLocale,
): string {
  if (locale === 'ar') return category.nameAr;
  if (locale === 'en') return category.nameEn;
  return category.nameFr;
}

// "12 artisans proches", "1 artisan proche", "Aucun artisan proche" (and the same in Arabic, English).
export function providerCountLabel(count: number, locale: AppLocale): string {
  const template = tradesStrings[locale].count[pluralForm(count, locale)];
  return template.replace('{n}', String(count));
}
