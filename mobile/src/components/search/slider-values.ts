import type { AppLocale } from '@/lib/locale';

import { PRICE_SLIDER, priceParams, type PriceRange } from './filters';
import { formatNumber, formatPrice } from './format';
import type { ScreenStrings } from './screen-strings';

// The values of the three filter sliders (R26) as they are written and read aloud.

// "12 km" (Latin digits in the three languages).
export function distanceValue(km: number, locale: AppLocale, text: ScreenStrings): string {
  return text.sheet.radiusOption.replace('{n}', formatNumber(km, 0, locale));
}

// "4,5 et plus".
export function ratingValue(rating: number, locale: AppLocale, text: ScreenStrings): string {
  return text.sheet.ratingValue.replace('{n}', formatNumber(rating, 1, locale));
}

// "30 DT", and "500 DT et plus" at the top of the slider (no upper limit there).
export function priceValue(price: number, locale: AppLocale, text: ScreenStrings): string {
  const written = formatPrice(price, locale);
  return price >= PRICE_SLIDER.max ? text.sheet.priceAbove.replace('{n}', written) : written;
}

// The chip of an active price range: "30 – 120 DT", "30 DT et plus", "Jusqu'à 120 DT".
export function priceRangeLabel(
  price: PriceRange | null,
  locale: AppLocale,
  text: ScreenStrings,
): string {
  const { min, max } = priceParams(price);
  if (min !== null && max !== null) {
    return `${formatNumber(min, 0, locale)} – ${formatPrice(max, locale)}`;
  }
  if (min !== null) return text.sheet.priceAbove.replace('{n}', formatPrice(min, locale));
  if (max !== null) return text.sheet.priceUpTo.replace('{n}', formatPrice(max, locale));
  return text.sheet.priceAny;
}
