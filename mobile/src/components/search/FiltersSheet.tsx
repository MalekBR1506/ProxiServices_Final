import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { categoryName } from '@/components/home/trades';
import type { Category } from '@/components/home/trades';
import { Button, Chip, Sheet } from '@/components/ui';
import type { AppLocale } from '@/lib/locale';
import { useTheme } from '@/lib/theme';

import { DELEGATIONS } from './delegations';
import { EMPTY_FILTERS, RADIUS_OPTIONS, SORT_KEYS, type SearchFilters } from './filters';
import type { ScreenStrings } from './screen-strings';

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

// The "Filtres" sheet: category, delegation, radius and sort. The choices are kept apart until
// "Appliquer", so the results do not reload at each tap. The sheet is rebuilt each time it opens.
export function FiltersSheet({
  visible,
  filters,
  categories,
  locale,
  text,
  onApply,
  onClose,
}: Readonly<{
  visible: boolean;
  filters: SearchFilters;
  categories: readonly Category[] | null;
  locale: AppLocale;
  text: ScreenStrings;
  onApply: (next: SearchFilters) => void;
  onClose: () => void;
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
}: Readonly<{
  initial: SearchFilters;
  categories: readonly Category[] | null;
  locale: AppLocale;
  text: ScreenStrings;
  onApply: (next: SearchFilters) => void;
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
        <Group title={sheet.delegation}>
          {DELEGATIONS.map(({ name }) => (
            <Chip
              key={name}
              label={name}
              selected={draft.delegation === name}
              onPress={() =>
                setDraft({ ...draft, delegation: draft.delegation === name ? null : name })
              }
            />
          ))}
        </Group>
        <Group title={sheet.radius}>
          <Chip
            label={sheet.radiusAny}
            selected={draft.radiusKm === null}
            onPress={() => setDraft({ ...draft, radiusKm: null })}
          />
          {RADIUS_OPTIONS.map((km) => (
            <Chip
              key={km}
              label={sheet.radiusOption.replace('{n}', String(km))}
              selected={draft.radiusKm === km}
              onPress={() => setDraft({ ...draft, radiusKm: km })}
            />
          ))}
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
