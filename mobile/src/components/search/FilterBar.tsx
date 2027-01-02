import { ScrollView } from 'react-native';

import { Chip } from '@/components/ui';
import { categoryName } from '@/components/home/trades';
import type { Category } from '@/components/home/trades';
import type { AppLocale } from '@/lib/locale';
import { useTheme } from '@/lib/theme';

import {
  appliedChips,
  clearAppliedChip,
  hasActiveFilters,
  isQuickChipOn,
  toggleQuickChip,
  EMPTY_FILTERS,
  MIN_RATING_CHIP,
  NEAR_CHIP_KM,
  type AppliedChip,
  type QuickChip,
  type SearchFilters,
} from './filters';
import { formatNumber } from './format';
import type { ScreenStrings } from './screen-strings';
import { distanceValue, priceRangeLabel, ratingValue } from './slider-values';

// The row of chips under the search field: "Filtres" (opens the sheet), the two quick chips that
// have a meaning in the API, the other active filters (tap to remove) and "Réinitialiser". "Libre
// aujourd'hui" of the design is left out: the API has no availability.
export function FilterBar({
  filters,
  categories,
  locale,
  text,
  placeName,
  onChange,
  onOpenSheet,
}: Readonly<{
  filters: SearchFilters;
  // The area of the searched point, from the answer ("La Marsa"), shown on the place chip.
  placeName: string | null;
  categories: readonly Category[] | null;
  locale: AppLocale;
  text: ScreenStrings;
  onChange: (next: SearchFilters) => void;
  onOpenSheet: () => void;
}>) {
  const { spacing, search } = useTheme();

  const quick: { key: QuickChip; label: string }[] = [
    {
      key: 'rating',
      label: text.noteChip.replace('{rating}', formatNumber(MIN_RATING_CHIP, 1, locale)),
    },
    { key: 'near', label: text.nearChip.replace('{n}', String(NEAR_CHIP_KM)) },
  ];

  const appliedLabel = (chip: AppliedChip): string => {
    if (chip === 'category') {
      const found = categories?.find((category) => category.slug === filters.category);
      return found ? categoryName(found, locale) : (filters.category ?? '');
    }
    if (chip === 'location') {
      const label = filters.location?.kind === 'pin' ? text.location.pin : text.location.me;
      return placeName ? `${label} · ${placeName}` : label;
    }
    if (chip === 'radius') return distanceValue(filters.radiusKm ?? 0, locale, text);
    if (chip === 'rating') return ratingValue(filters.minRating ?? 0, locale, text);
    return priceRangeLabel(filters.price, locale, text);
  };

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      style={{ marginHorizontal: -spacing.page, marginTop: search.screen.chipsMarginTop }}
      contentContainerStyle={{
        paddingHorizontal: spacing.page,
        gap: search.screen.chipsGap,
        alignItems: 'center',
      }}
    >
      <Chip icon="sliders" label={text.filters} onPress={onOpenSheet} />
      {quick.map((chip) => (
        <Chip
          key={chip.key}
          label={chip.label}
          selected={isQuickChipOn(filters, chip.key)}
          onPress={() => onChange(toggleQuickChip(filters, chip.key))}
        />
      ))}
      {appliedChips(filters).map((chip) => (
        <Chip
          key={chip}
          icon="x"
          selected
          label={appliedLabel(chip)}
          onPress={() => onChange(clearAppliedChip(filters, chip))}
        />
      ))}
      {hasActiveFilters(filters) ? (
        <Chip icon="rotate-ccw" label={text.sheet.reset} onPress={() => onChange(EMPTY_FILTERS)} />
      ) : null}
    </ScrollView>
  );
}
