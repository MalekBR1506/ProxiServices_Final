import Feather from '@expo/vector-icons/Feather';
import { useState, type ComponentRef, type Ref } from 'react';
import {
  Pressable,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';

import { minTouchTarget, strengthColor, useTheme, withAlpha } from '@/lib/theme';

// Atelier text field (docs/design/screens/10-login.png and 11-register.png):
// label above, 56 high cream field, olive focus border + soft ring, error line with an alert icon.
export type TextFieldProps = Readonly<
  Omit<TextInputProps, 'style' | 'secureTextEntry'> & {
    label: string;
    // Error message shown under the field, with an alert icon. Also turns the border red.
    error?: string;
    // Red border without a message under the field: the message is shown elsewhere (for example
    // above the submit button of a form).
    invalid?: boolean;
    // Fixed text before the value, for example '+216'.
    prefix?: string;
    // Feather icon on the left, for example 'mail' or 'lock'.
    leftIcon?: keyof typeof Feather.glyphMap;
    // Password field: hides the text and shows the eye button.
    secure?: boolean;
    showPasswordLabel?: string;
    hidePasswordLabel?: string;
    // Password strength from 0 to 4 (number of filled segments) and the text under the bar.
    strength?: 0 | 1 | 2 | 3 | 4;
    strengthLabel?: string;
    ref?: Ref<ComponentRef<typeof TextInput>>;
    containerStyle?: StyleProp<ViewStyle>;
  }
>;

export function TextField({
  label,
  error,
  invalid = false,
  prefix,
  leftIcon,
  secure = false,
  showPasswordLabel = 'Afficher le mot de passe',
  hidePasswordLabel = 'Masquer le mot de passe',
  strength,
  strengthLabel,
  ref,
  containerStyle,
  onFocus,
  onBlur,
  editable = true,
  accessibilityLabel,
  ...inputProps
}: TextFieldProps) {
  const { colors, typography, radius, spacing, textField, isDark } = useTheme();
  const [focused, setFocused] = useState(false);
  const [revealed, setRevealed] = useState(false);

  const hasError = Boolean(error);
  const showsError = hasError || invalid;
  const idleBorder = focused ? colors.primary : colors.line;
  const borderColor = showsError ? colors.error : idleBorder;
  const ring = focused && !showsError;
  // Colour of the strength bar and of its label (none while nothing is typed).
  const strengthTone = strength ? strengthColor(strength, colors, isDark) : undefined;

  return (
    <View style={[{ gap: textField.labelGap }, containerStyle]}>
      <Text
        style={[typography.bodyStrong, { fontSize: textField.labelFontSize, color: colors.text }]}
      >
        {label}
      </Text>

      <View>
        {ring ? (
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: -textField.ringWidth,
              bottom: -textField.ringWidth,
              start: -textField.ringWidth,
              end: -textField.ringWidth,
              borderRadius: radius.input + textField.ringWidth,
              backgroundColor: withAlpha(colors.primary, textField.ringOpacity),
            }}
          />
        ) : null}
        <View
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
            opacity: editable ? 1 : 0.6,
          }}
        >
          {leftIcon ? (
            <Feather name={leftIcon} size={textField.iconSize} color={colors.text} />
          ) : null}
          {prefix ? (
            <Text
              style={[
                typography.bodyStrong,
                {
                  color: colors.textMuted,
                  paddingEnd: textField.prefixPaddingEnd,
                  borderEndWidth: 1,
                  borderEndColor: colors.line,
                },
              ]}
            >
              {prefix}
            </Text>
          ) : null}
          <TextInput
            {...inputProps}
            ref={ref}
            editable={editable}
            secureTextEntry={secure && !revealed}
            accessibilityLabel={accessibilityLabel ?? label}
            placeholderTextColor={colors.textMuted}
            selectionColor={colors.primary}
            onFocus={(event) => {
              setFocused(true);
              onFocus?.(event);
            }}
            onBlur={(event) => {
              setFocused(false);
              onBlur?.(event);
            }}
            style={[
              typography.body,
              { flex: 1, minWidth: 0, paddingVertical: 0, color: colors.text },
            ]}
          />
          {secure ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={revealed ? hidePasswordLabel : showPasswordLabel}
              accessibilityState={{ selected: revealed }}
              hitSlop={{
                top: (minTouchTarget - textField.iconSize) / 2,
                bottom: (minTouchTarget - textField.iconSize) / 2,
                left: (minTouchTarget - textField.iconSize) / 2,
                right: (minTouchTarget - textField.iconSize) / 2,
              }}
              onPress={() => setRevealed((value) => !value)}
            >
              <Feather
                name={revealed ? 'eye-off' : 'eye'}
                size={textField.iconSize}
                color={colors.textMuted}
              />
            </Pressable>
          ) : null}
        </View>
      </View>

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

      {strength !== undefined ? (
        <View
          accessible
          accessibilityLabel={strengthLabel}
          accessibilityValue={{ min: 0, max: textField.strengthSegments, now: strength }}
          style={{ gap: textField.strengthGap * 2 }}
        >
          <View style={{ flexDirection: 'row', gap: textField.strengthGap }}>
            {Array.from({ length: textField.strengthSegments }, (_, index) => (
              <View
                key={index}
                style={{
                  flex: 1,
                  height: textField.strengthHeight,
                  borderRadius: textField.strengthRadius,
                  backgroundColor: index < strength ? strengthTone : colors.line,
                }}
              />
            ))}
          </View>
          {strengthLabel ? (
            <Text style={[typography.small, { color: strengthTone ?? colors.textMuted }]}>
              {strengthLabel}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
