import { Pressable, Text, View } from 'react-native';

import { minTouchTarget, useTheme } from '@/lib/theme';

export type ChipTab<T extends string = string> = Readonly<{
  value: T;
  label: string;
  count: number;
  // What a screen reader says (name and count). The label and the count when missing.
  spoken?: string;
}>;

export type ChipTabsProps<T extends string = string> = Readonly<{
  // One array per line of chips. The chips of a line have the same width and all are always shown.
  rows: readonly (readonly ChipTab<T>[])[];
  value: T;
  onChange: (value: T) => void;
  // Name of the group for screen readers, for example 'Filtrer les réservations'.
  accessibilityLabel?: string;
}>;

const MAX_SHOWN = 99;

// Filter chips on fixed lines, each with its count in a small badge on its top corner. A chip with a
// count of 0 stays in place, greyed out and not tappable. It mirrors by itself in Arabic.
export function ChipTabs<T extends string = string>({
  rows,
  value,
  onChange,
  accessibilityLabel,
}: ChipTabsProps<T>) {
  const { colors, typography, spacing, radius, chip, isDark } = useTheme();

  const selectedBackground = isDark ? colors.primary : colors.primaryDeep;
  const selectedText = isDark ? colors.onPrimary : colors.surface;

  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
      style={{ gap: spacing.md }}
    >
      {rows.map((row, index) => (
        // The top room is for the badges, which stick out of the corner of the chips.
        <View key={index} style={{ flexDirection: 'row', gap: spacing.sm, paddingTop: spacing.xs }}>
          {row.map((option) => {
            const empty = option.count === 0;
            const selected = !empty && option.value === value;
            const background = selected ? selectedBackground : colors.surface;
            const foreground = selected ? selectedText : empty ? colors.textMuted : colors.text;
            return (
              <Pressable
                key={option.value}
                accessibilityRole="tab"
                accessibilityLabel={option.spoken ?? `${option.label}, ${option.count}`}
                accessibilityState={{ selected, disabled: empty }}
                disabled={empty}
                onPress={() => onChange(option.value)}
                testID={`tab-${option.value}`}
                style={{
                  flex: 1,
                  minHeight: minTouchTarget,
                  alignItems: 'center',
                  justifyContent: 'center',
                  paddingHorizontal: chip.paddingHorizontal / 2,
                  borderRadius: radius.full,
                  borderWidth: chip.borderWidth,
                  borderColor: selected ? selectedBackground : colors.line,
                  backgroundColor: background,
                  opacity: empty ? 0.55 : 1,
                }}
              >
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.8}
                  style={[typography.bodyStrong, { fontSize: chip.fontSize, color: foreground }]}
                >
                  {option.label}
                </Text>
                {empty ? null : (
                  <View
                    // The badge only repeats the count of the accessibility label.
                    accessibilityElementsHidden
                    importantForAccessibility="no-hide-descendants"
                    style={{
                      position: 'absolute',
                      top: -spacing.sm,
                      end: -spacing.xs,
                      minWidth: spacing.lg + spacing.xs,
                      height: spacing.lg + spacing.xs,
                      paddingHorizontal: spacing.xs,
                      borderRadius: radius.full,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: colors.accent,
                    }}
                  >
                    <Text style={[typography.small, { color: colors.onAccent }]}>
                      {option.count > MAX_SHOWN ? `${MAX_SHOWN}+` : option.count}
                    </Text>
                  </View>
                )}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}
