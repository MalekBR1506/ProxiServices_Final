import { ScrollView } from 'react-native';

import { useTheme } from '@/lib/theme';

import { Chip } from './Chip';

export type ChipTab<T extends string = string> = Readonly<{
  value: T;
  label: string;
  count: number;
}>;

export type ChipTabsProps<T extends string = string> = Readonly<{
  options: readonly ChipTab<T>[];
  value: T;
  onChange: (value: T) => void;
  // Name of the row for screen readers, for example 'Filtrer les réservations'.
  accessibilityLabel?: string;
}>;

// A row of chips that scrolls sideways, each with its count: for filters with too many choices for a
// SegmentedControl. It mirrors by itself in Arabic.
export function ChipTabs<T extends string = string>({
  options,
  value,
  onChange,
  accessibilityLabel,
}: ChipTabsProps<T>) {
  const { spacing } = useTheme();

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
      // Room for the touch area of the chips, which is taller than they look.
      contentContainerStyle={{ gap: spacing.sm, paddingVertical: spacing.xs }}
    >
      {options.map((option) => (
        <Chip
          key={option.value}
          label={`${option.label} · ${option.count}`}
          selected={option.value === value}
          onPress={() => onChange(option.value)}
          testID={`tab-${option.value}`}
        />
      ))}
    </ScrollView>
  );
}
