import Feather from '@expo/vector-icons/Feather';
import { useEffect, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  I18nManager,
  Pressable,
  View,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { dur, ease, spring, useReduceMotion } from '@/lib/motion';
import { minTouchTarget, useTheme } from '@/lib/theme';

// Atelier button (docs/design/design-system.md, "Buttons").
//  - action:    terracotta. The ONE action that moves the user forward on a screen (at most one per screen).
//  - primary:   olive. Every other main button.
//  - secondary: cream, ink text, round dark arrow on the right.
//  - ghost:     no background, for quiet actions.
//  - critical:  the error red, for an action that can not be undone (delete my account). Never the
//               default: use it only on the last step of a destructive flow.
//  - criticalOutline: the same red as a line and a text, no fill, for the destructive button placed next to
//               the safe one ("Garder mon compte" filled, "Supprimer définitivement" outlined).
export type ButtonVariant =
  'action' | 'primary' | 'secondary' | 'ghost' | 'critical' | 'criticalOutline';
export type ButtonSize = 'md' | 'sm';

export type ButtonProps = Readonly<
  Omit<PressableProps, 'style' | 'children' | 'disabled'> & {
    label: string;
    variant?: ButtonVariant;
    size?: ButtonSize;
    // Round arrow on the right. On by default for `secondary`.
    arrow?: boolean;
    loading?: boolean;
    disabled?: boolean;
    // Left icon (Feather name).
    icon?: keyof typeof Feather.glyphMap;
    style?: StyleProp<ViewStyle>;
  }
>;

export function Button({
  label,
  variant = 'primary',
  size = 'md',
  arrow,
  loading = false,
  disabled = false,
  icon,
  style,
  onPress,
  accessibilityLabel,
  accessibilityHint,
  testID,
  ...rest
}: ButtonProps) {
  const { colors, typography, radius, button, isDark } = useTheme();
  const reduceMotion = useReduceMotion();
  const [fullWidth, setFullWidth] = useState<number | null>(null);
  const press = useSharedValue(1);
  const loadingProgress = useSharedValue(loading ? 1 : 0);

  useEffect(() => {
    const target = loading ? 1 : 0;
    loadingProgress.set(
      reduceMotion ? target : withTiming(target, { duration: dur.base, easing: ease }),
    );
  }, [loading, reduceMotion, loadingProgress]);

  const height = size === 'sm' ? button.smallHeight : button.height;
  const isGhost = variant === 'ghost';
  const isOutline = variant === 'criticalOutline';
  const showArrow = arrow ?? variant === 'secondary';
  const inactive = disabled && !loading;

  const palette = {
    action: {
      background: colors.accent,
      text: colors.onAccent,
      circle: colors.onAccent,
      arrow: colors.accent,
    },
    primary: {
      background: colors.primary,
      text: colors.onPrimary,
      circle: colors.onPrimary,
      arrow: colors.primary,
    },
    secondary: {
      background: colors.surface,
      text: colors.text,
      circle: colors.text,
      arrow: colors.surface,
    },
    critical: {
      background: colors.error,
      text: colors.onPrimary,
      circle: colors.onPrimary,
      arrow: colors.error,
    },
    criticalOutline: {
      background: 'transparent',
      text: colors.error,
      circle: colors.error,
      arrow: colors.background,
    },
    ghost: {
      background: 'transparent',
      text: colors.text,
      circle: colors.text,
      arrow: colors.background,
    },
  }[variant];

  const background = inactive && !isGhost && !isOutline ? colors.disabled : palette.background;
  // The design shows white text on the disabled button; in dark mode that would vanish, so use muted text.
  const disabledText = isDark || isGhost || isOutline ? colors.textMuted : colors.onPrimary;
  const borderColor = inactive ? colors.disabled : colors.error;
  const textColor = inactive ? disabledText : palette.text;
  const circleColor = inactive ? textColor : palette.circle;
  const arrowColor = inactive ? background : palette.arrow;

  const fontSize = size === 'sm' ? button.smallFontSize : typography.button.fontSize;
  const hitSlop = Math.max(0, (minTouchTarget - height) / 2);

  const containerStyle = useAnimatedStyle(() => {
    const scale = press.get();
    if (fullWidth === null) return { transform: [{ scale }] };
    return {
      width: interpolate(loadingProgress.get(), [0, 1], [fullWidth, button.loadingSize]),
      transform: [{ scale }],
    };
  });
  const labelStyle = useAnimatedStyle(() => ({ opacity: 1 - loadingProgress.get() }));
  const spinnerStyle = useAnimatedStyle(() => ({ opacity: loadingProgress.get() }));

  const setPressed = (pressed: boolean) => {
    const target = pressed ? button.pressScale : 1;
    press.set(reduceMotion ? target : withSpring(target, spring));
  };

  const arrowIcon: keyof typeof Feather.glyphMap = I18nManager.isRTL ? 'arrow-left' : 'arrow-right';
  const content: ReactNode = (
    <>
      {icon ? (
        <Animated.View style={labelStyle}>
          <Feather name={icon} size={button.arrowIconSize} color={textColor} />
        </Animated.View>
      ) : null}
      <Animated.Text
        numberOfLines={1}
        style={[typography.button, { color: textColor, fontSize, flexShrink: 1 }, labelStyle]}
      >
        {label}
      </Animated.Text>
      {showArrow ? (
        <Animated.View
          style={[
            {
              marginStart: 'auto',
              width: button.arrowSize,
              height: button.arrowSize,
              borderRadius: radius.full,
              backgroundColor: circleColor,
              alignItems: 'center',
              justifyContent: 'center',
            },
            labelStyle,
          ]}
        >
          <Feather name={arrowIcon} size={button.arrowIconSize} color={arrowColor} />
        </Animated.View>
      ) : null}
    </>
  );

  return (
    <View
      style={[{ alignItems: 'center' }, style]}
      onLayout={(event) => {
        if (!loading) setFullWidth(event.nativeEvent.layout.width);
      }}
    >
      <Animated.View
        style={[{ alignSelf: fullWidth === null ? 'stretch' : 'center' }, containerStyle]}
      >
        <Pressable
          {...rest}
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel ?? label}
          accessibilityHint={accessibilityHint}
          accessibilityState={{ disabled: disabled || loading, busy: loading }}
          disabled={disabled || loading}
          hitSlop={{ top: hitSlop, bottom: hitSlop }}
          testID={testID}
          onPress={onPress}
          onPressIn={() => setPressed(true)}
          onPressOut={() => setPressed(false)}
          style={{
            height,
            borderRadius: height / 2,
            backgroundColor: background,
            ...(isOutline ? { borderWidth: 1.5, borderColor } : null),
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: showArrow ? 'flex-start' : 'center',
            gap: button.gap,
            paddingStart: showArrow ? button.arrowPaddingStart : button.paddingHorizontal,
            paddingEnd: showArrow ? button.arrowPaddingEnd : button.paddingHorizontal,
            overflow: 'hidden',
          }}
        >
          {content}
          <Animated.View
            pointerEvents="none"
            style={[
              {
                position: 'absolute',
                top: 0,
                bottom: 0,
                start: 0,
                end: 0,
                alignItems: 'center',
                justifyContent: 'center',
              },
              spinnerStyle,
            ]}
          >
            <ActivityIndicator size={button.spinnerSize} color={textColor} />
          </Animated.View>
        </Pressable>
      </Animated.View>
    </View>
  );
}
