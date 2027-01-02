import type { AppLocale } from '@/lib/locale';

import { PRICE_SLIDER } from './filters';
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
