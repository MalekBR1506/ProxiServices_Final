import Feather from '@expo/vector-icons/Feather';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/lib/theme';

import { Sheet } from './Sheet';

export type SelectOption<T extends string = string> = Readonly<{
  value: T;
  label: string;
  // Small text under the label.
  description?: string;
}>;

export type SelectProps<T extends string = string> = Readonly<{
  label: string;
  options: readonly SelectOption<T>[];
  value: T | null;
  onValueChange: (value: T) => void;
  placeholder?: string;
  // Title of the sheet. Default: the field label.
  sheetTitle?: string;
  error?: string;
  leftIcon?: keyof typeof Feather.glyphMap;
  closeLabel?: string;
  disabled?: boolean;
  containerStyle?: StyleProp<ViewStyle>;
  testID?: string;
}>;

// A field that looks like TextField and opens its options in a Sheet: radio rows, the chosen one in olive.
export function Select<T extends string = string>({
  label,
  options,
  value,
  onValueChange,
  placeholder = '',
  sheetTitle,
  error,
  leftIcon,
  closeLabel,
  disabled = false,
  containerStyle,
  testID,
}: SelectProps<T>) {
  const { colors, typography, radius, spacing, textField, select } = useTheme();
  const [open, setOpen] = useState(false);

  const selected = options.find((option) => option.value === value);
  const hasError = Boolean(error);
  const idleBorder = open ? colors.primary : colors.line;
  const borderColor = hasError ? colors.error : idleBorder;
  const shown = selected?.label ?? placeholder;

  return (
    <View style={[{ gap: textField.labelGap }, containerStyle]}>
      <Text
        style={[typography.bodyStrong, { fontSize: textField.labelFontSize, color: colors.text }]}
      >
        {label}
      </Text>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${shown}`}
        accessibilityState={{ disabled, expanded: open }}
        disabled={disabled}
        testID={testID}
        onPress={() => setOpen(true)}
        style={{
          height: textField.height,
          flexDirection: 'row',
          alignItems: 'center',
          gap: textField.gap,
          paddingHorizontal: textField.paddingHorizontal,
          borderRadius: radius.input,
          borderWidth: textField.borderWidth,
          borderColor,
          backgroundColor: colors.surface,
          opacity: disabled ? 0.6 : 1,
        }}
      >
        {leftIcon ? (
          <Feather name={leftIcon} size={textField.iconSize} color={colors.text} />
        ) : null}
        <Text
          numberOfLines={1}
          style={[typography.body, { flex: 1, color: selected ? colors.text : colors.textMuted }]}
        >
          {shown}
        </Text>
        <Feather name="chevron-down" size={select.chevronSize} color={colors.textMuted} />
      </Pressable>

      {hasError ? (
        <View
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          style={{ flexDirection: 'row', alignItems: 'center', gap: textField.errorGap }}
        >
          <Feather name="alert-triangle" size={spacing.lg} color={colors.error} />
          <Text
            style={[
              typography.small,
              { fontSize: textField.errorFontSize, color: colors.error, flexShrink: 1 },
            ]}
          >
            {error}
          </Text>
        </View>
      ) : null}

      <Sheet
        visible={open}
        onClose={() => setOpen(false)}
        title={sheetTitle ?? label}
        closeLabel={closeLabel}
      >
        <ScrollView
          accessibilityRole="radiogroup"
          bounces={false}
          style={{ flexGrow: 0 }}
          contentContainerStyle={{ paddingBottom: spacing.md }}
        >
          {options.map((option) => {
            const checked = option.value === value;
            return (
              <Pressable
                key={option.value}
                accessibilityRole="radio"
                accessibilityLabel={
                  option.description ? `${option.label}, ${option.description}` : option.label
                }
                accessibilityState={{ checked }}
                onPress={() => {
                  onValueChange(option.value);
                  setOpen(false);
                }}
                style={{
                  minHeight: select.optionHeight,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: select.optionGap,
                  borderBottomWidth: 1,
                  borderBottomColor: colors.line,
                }}
              >
                <View
                  style={{
                    width: select.radioSize,
                    height: select.radioSize,
                    borderRadius: radius.full,
                    borderWidth: select.radioBorderWidth,
                    borderColor: checked ? colors.primary : colors.line,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {checked ? (
                    <View
                      style={{
                        width: select.radioDotSize,
                        height: select.radioDotSize,
                        borderRadius: radius.full,
                        backgroundColor: colors.primary,
                      }}
                    />
                  ) : null}
                </View>
                <View style={{ flex: 1 }}>
                  <Text
                    style={[
                      checked ? typography.bodyStrong : typography.body,
                      { color: checked ? colors.primary : colors.text },
                    ]}
                  >
                    {option.label}
                  </Text>
                  {option.description ? (
                    <Text style={[typography.small, { color: colors.textMuted }]}>
                      {option.description}
                    </Text>
                  ) : null}
                </View>
              </Pressable>
            );
          })}
        </ScrollView>
      </Sheet>
    </View>
  );
}
