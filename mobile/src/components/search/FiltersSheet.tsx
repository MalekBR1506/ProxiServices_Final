import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { categoryName } from '@/components/home/trades';
import type { Category } from '@/components/home/trades';
import { Slider } from '@/components/slider/Slider';
import { Button, Chip, Sheet } from '@/components/ui';
import type { AppLocale } from '@/lib/locale';
import { useTheme } from '@/lib/theme';

import {
  DEFAULT_DISTANCE_KM,
  DISTANCE_SLIDER,
  EMPTY_FILTERS,
  PRICE_SLIDER,
  RATING_SLIDER,
  SORT_KEYS,
  type SearchFilters,
} from './filters';
import type { ScreenStrings } from './screen-strings';
import { distanceValue, priceValue, ratingValue } from './slider-values';

// A slider takes the whole width of its group, under the "any" chip.
const FULL_WIDTH = { width: '100%' } as const;

const clamp = (value: number, { min, max }: { min: number; max: number }) =>
  Math.min(max, Math.max(min, value));

function Group({ title, children }: Readonly<{ title: string; children: React.ReactNode }>) {
  const { colors, typography, search } = useTheme();
  return (
    <View style={{ gap: search.screen.sheetChipsGap }}>
      <Text accessibilityRole="header" style={[typography.bodyStrong, { color: colors.text }]}>
        {title}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: search.screen.sheetChipsGap }}>
        {children}
      </View>
    </View>
  );
}

// The "Filtres" sheet: category, place (the phone or a pin on the map, R26), distance, rating and
// price (sliders, R26) and sort. The choices are kept apart until
// "Appliquer", so the results do not reload at each tap. The sheet is rebuilt each time it opens.
export function FiltersSheet({
  visible,
  filters,
  categories,
  locale,
  text,
  onApply,
  onClose,
  onPickOnMap,
}: Readonly<{
  visible: boolean;
  filters: SearchFilters;
  categories: readonly Category[] | null;
  locale: AppLocale;
  text: ScreenStrings;
  onApply: (next: SearchFilters) => void;
  onClose: () => void;
  // "Choisir sur la carte": the sheet closes and the map opens, where a long press puts the pin.
  onPickOnMap: () => void;
}>) {
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={text.sheet.title}
      closeLabel={text.sheet.close}
    >
      {visible ? (
        <SheetBody
          initial={filters}
          categories={categories}
          locale={locale}
          text={text}
          onApply={onApply}
          onPickOnMap={onPickOnMap}
        />
      ) : null}
    </Sheet>
  );
}

function SheetBody({
  initial,
  categories,
  locale,
  text,
  onApply,
  onPickOnMap,
}: Readonly<{
  initial: SearchFilters;
  categories: readonly Category[] | null;
  locale: AppLocale;
  text: ScreenStrings;
  onApply: (next: SearchFilters) => void;
  onPickOnMap: () => void;
}>) {
  const { search } = useTheme();
  const [draft, setDraft] = useState(initial);
  const { sheet } = text;

  return (
    <View style={{ gap: search.screen.sheetGap }}>
      <ScrollView
        style={{ maxHeight: search.screen.sheetMaxHeight }}
        contentContainerStyle={{ gap: search.screen.sheetGap }}
      >
        <Group title={sheet.category}>
          {categories?.map((category) => (
            <Chip
              key={category.slug}
              label={categoryName(category, locale)}
              selected={draft.category === category.slug}
              onPress={() =>
                setDraft({
                  ...draft,
                  category: draft.category === category.slug ? null : category.slug,
                })
              }
            />
          ))}
        </Group>
        <Group title={sheet.location}>
          <Chip
            label={sheet.locationAny}
            selected={draft.location === null}
            onPress={() => setDraft({ ...draft, location: null })}
          />
          <Chip
            icon="crosshair"
            label={text.location.me}
            selected={draft.location?.kind === 'me'}
            onPress={() => setDraft({ ...draft, location: { kind: 'me' } })}
          />
          {initial.location?.kind === 'pin' ? (
            <Chip
              icon="map-pin"
              label={text.location.pin}
              selected={draft.location?.kind === 'pin'}
              onPress={() => setDraft({ ...draft, location: initial.location })}
            />
          ) : null}
          <Chip
            icon="map"
            label={text.location.pickOnMap}
            onPress={() => {
              onApply(draft);
              onPickOnMap();
            }}
          />
        </Group>
        <Group title={sheet.radius}>
          <Chip
            label={sheet.radiusAny}
            selected={draft.radiusKm === null}
            onPress={() => setDraft({ ...draft, radiusKm: null })}
          />
          <View style={FULL_WIDTH}>
            <Slider
              label={sheet.radius}
              values={[clamp(draft.radiusKm ?? DEFAULT_DISTANCE_KM, DISTANCE_SLIDER)]}
              onChange={([radiusKm]) => setDraft({ ...draft, radiusKm })}
              {...DISTANCE_SLIDER}
              format={(km) => distanceValue(km, locale, text)}
              increaseLabel={sheet.increase}
              decreaseLabel={sheet.decrease}
            />
          </View>
        </Group>
        <Group title={sheet.rating}>
          <Chip
            label={sheet.ratingAny}
            selected={draft.minRating === null}
            onPress={() => setDraft({ ...draft, minRating: null })}
          />
          <View style={FULL_WIDTH}>
            <Slider
              label={sheet.rating}
              values={[clamp(draft.minRating ?? RATING_SLIDER.min, RATING_SLIDER)]}
              onChange={([minRating]) => setDraft({ ...draft, minRating })}
              {...RATING_SLIDER}
              format={(rating) => ratingValue(rating, locale, text)}
              increaseLabel={sheet.increase}
              decreaseLabel={sheet.decrease}
            />
          </View>
        </Group>
        <Group title={sheet.price}>
          <Chip
            label={sheet.priceAny}
            selected={draft.price === null}
            onPress={() => setDraft({ ...draft, price: null })}
          />
          <View style={FULL_WIDTH}>
            <Slider
              label={sheet.price}
              values={[draft.price?.min ?? PRICE_SLIDER.min, draft.price?.max ?? PRICE_SLIDER.max]}
              onChange={([min, max]) => setDraft({ ...draft, price: { min, max } })}
              {...PRICE_SLIDER}
              format={(price) => priceValue(price, locale, text)}
              thumbLabels={[sheet.priceLow, sheet.priceHigh]}
              increaseLabel={sheet.increase}
              decreaseLabel={sheet.decrease}
            />
          </View>
        </Group>
        <Group title={sheet.sort}>
          <Chip
            label={sheet.sortDefault}
            selected={draft.sort === null}
            onPress={() => setDraft({ ...draft, sort: null })}
          />
          {SORT_KEYS.map((key) => (
            <Chip
              key={key}
              label={text.sortLabels[key]}
              selected={draft.sort === key}
              onPress={() => setDraft({ ...draft, sort: key })}
            />
          ))}
        </Group>
      </ScrollView>
      <View style={{ flexDirection: 'row', gap: search.screen.sheetChipsGap }}>
        <Button
          variant="ghost"
          label={sheet.reset}
          onPress={() => setDraft({ ...EMPTY_FILTERS })}
          style={{ flex: 1 }}
        />
        <Button
          variant="primary"
          label={sheet.apply}
          onPress={() => onApply(draft)}
          style={{ flex: 1 }}
        />
      </View>
    </View>
  );
}
