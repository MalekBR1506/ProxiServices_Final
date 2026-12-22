import Feather from '@expo/vector-icons/Feather';
import { useEffect, type ComponentProps } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { emptyStateLabel, hasEmptyAction } from '@/lib/empty-state';
import { errorMessage, errorTitle, isNetworkError } from '@/lib/error-messages';
import { dur, ease, useReduceMotion } from '@/lib/motion';
import { useTheme } from '@/lib/theme';

import { Button } from './Button';
import { Card } from './Card';

// The states of a screen that loads data (docs: skill proxiservice-screen, "Required states").
//  - LoadingState: while the first load runs. A spinner with a label, or a skeleton that has the
//    layout of the rows that are coming.
//  - ErrorState: when a load failed. What went wrong, in French, and a "Réessayer" button.
//  - EmptyState: when the load worked but there is nothing to show. A short title, an optional
//    sentence and the action that fixes it ("Aucune réservation" -> "Trouver un artisan").

const MAX_SKELETON_ROWS = 6;

// ---------- LoadingState ----------

export type LoadingStateProps = Readonly<{
  // Spinner (default) or rows of placeholders that look like the real list.
  variant?: 'spinner' | 'skeleton';
  // Read by screen readers, and shown under the spinner. Default: the dictionary text "states.loading".
  label?: string;
  // Number of placeholder rows of the skeleton (default 3, at most 6).
  rows?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}>;

export function LoadingState({
  variant = 'spinner',
  label,
  rows = 3,
  style,
  testID,
}: LoadingStateProps) {
  const { t } = useTranslation();
  const accessibilityLabel = label ?? t('states.loading');
  const common = { accessibilityLabel, style, testID } as const;
  return variant === 'skeleton' ? (
    <SkeletonRows {...common} rows={rows} />
  ) : (
    <Spinner {...common} label={label} />
  );
}

type PartProps = Readonly<{
  accessibilityLabel: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}>;

function Spinner({ accessibilityLabel, label, style, testID }: PartProps & { label?: string }) {
  const { colors, typography, spacing } = useTheme();
  const reduceMotion = useReduceMotion();

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ busy: true }}
      testID={testID}
      style={[{ alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xxl }, style]}
    >
      {reduceMotion ? (
        // Reduce motion: a still icon instead of the turning spinner.
        <Feather name="loader" size={28} color={colors.primary} />
      ) : (
        <ActivityIndicator size="large" color={colors.primary} />
      )}
      {label ? (
        <Text style={[typography.small, { color: colors.textMuted, textAlign: 'center' }]}>
          {label}
        </Text>
      ) : null}
    </View>
  );
}

function SkeletonRows({ accessibilityLabel, rows, style, testID }: PartProps & { rows: number }) {
  const { colors, spacing, radius } = useTheme();
  const reduceMotion = useReduceMotion();
  const pulse = useSharedValue(1);

  // The rows breathe (opacity only). With reduce motion they stay still.
  useEffect(() => {
    if (reduceMotion) {
      pulse.set(1);
      return;
    }
    const step = { duration: dur.slow, easing: ease };
    pulse.set(withRepeat(withSequence(withTiming(0.55, step), withTiming(1, step)), -1));
  }, [reduceMotion, pulse]);

  const pulseStyle = useAnimatedStyle(() => ({ opacity: pulse.get() }));

  const block = { backgroundColor: colors.surfaceAlt, borderRadius: radius.thumbnail } as const;
  const count = Math.min(Math.max(Math.floor(rows), 1), MAX_SKELETON_ROWS);

  return (
    <Animated.View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ busy: true }}
      testID={testID}
      style={[{ gap: spacing.md }, style, pulseStyle]}
    >
      {Array.from({ length: count }, (_unused, index) => (
        <Card key={index} size="sm">
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
            <View style={[block, { width: spacing.xxxl, height: spacing.xxxl }]} />
            <View style={{ flex: 1, gap: spacing.sm }}>
              <View style={[block, { width: '60%', height: spacing.lg }]} />
              <View style={[block, { width: '30%', height: spacing.lg }]} />
              <View style={[block, { width: '45%', height: spacing.md }]} />
            </View>
          </View>
        </Card>
      ))}
    </Animated.View>
  );
}

// ---------- ErrorState ----------

export type ErrorStateProps = Readonly<{
  // The `code` of the ApiError (lib/api.ts): the message is chosen from it (lib/error-messages.ts).
  code?: string;
  // Replaces the message of the code, for an error that is not an API error.
  message?: string;
  // Short title (default: the dictionary text "errors.loadFailedTitle"). Not shown in the compact form.
  title?: string;
  // "Réessayer" calls it. Without it the state has no button.
  onRetry?: () => void;
  retryLabel?: string;
  // One row under a list (a next page that failed): the message, and a small button on the right.
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}>;

export function ErrorState({
  code,
  message,
  title: titleProp,
  onRetry,
  retryLabel,
  compact = false,
  style,
  testID,
}: ErrorStateProps) {
  const { colors, typography, spacing } = useTheme();
  const { t } = useTranslation();
  const title = titleProp ?? errorTitle();
  const retry = retryLabel ?? t('buttons.retry');
  const text = message ?? errorMessage(code);
  const icon = isNetworkError(code) ? 'wifi-off' : 'alert-circle';

  // A screen reader hears the problem as soon as it appears.
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(compact ? text : `${title}. ${text}`);
  }, [compact, title, text]);

  if (compact) {
    // One row: the problem on the left, a small "Réessayer" on the right.
    return (
      <View
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        testID={testID}
        style={[
          {
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: spacing.md,
            paddingTop: spacing.md,
          },
          style,
        ]}
      >
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Feather name={icon} size={18} color={colors.error} />
          <Text style={[typography.small, { color: colors.error, flexShrink: 1 }]}>{text}</Text>
        </View>
        {onRetry ? <Button label={retry} variant="primary" size="sm" onPress={onRetry} /> : null}
      </View>
    );
  }

  return (
    <Card testID={testID} style={style}>
      <View
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        style={{ alignItems: 'center', gap: spacing.md }}
      >
        <Feather name={icon} size={28} color={colors.error} />
        <Text
          accessibilityRole="header"
          style={[typography.heading, { color: colors.text, textAlign: 'center' }]}
        >
          {title}
        </Text>
        <Text style={[typography.body, { color: colors.error, textAlign: 'center' }]}>{text}</Text>
        {onRetry ? <Button label={retry} variant="primary" onPress={onRetry} /> : null}
      </View>
    </Card>
  );
}

// ---------- EmptyState ----------

export type EmptyStateProps = Readonly<{
  // A Feather icon name. Default: an empty tray.
  icon?: ComponentProps<typeof Feather>['name'];
  title: string;
  message?: string;
  // The action that fixes the emptiness. The button shows only when both are given.
  actionLabel?: string;
  onAction?: () => void;
  // A second, quieter way out (for example "Effacer les filtres" under "Élargir la zone").
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}>;

export function EmptyState({
  icon = 'inbox',
  title,
  message,
  actionLabel,
  onAction,
  secondaryActionLabel,
  onSecondaryAction,
  style,
  testID,
}: EmptyStateProps) {
  const { colors, typography, spacing } = useTheme();

  return (
    <View
      testID={testID}
      style={[{ alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xxl }, style]}
    >
      {/* One reading for the text; the button stays a separate stop of its own. */}
      <View
        accessible
        accessibilityLabel={emptyStateLabel(title, message)}
        style={{ alignItems: 'center', gap: spacing.md }}
      >
        <Feather name={icon} size={28} color={colors.textMuted} />
        <Text
          accessibilityRole="header"
          style={[typography.heading, { color: colors.text, textAlign: 'center' }]}
        >
          {title}
        </Text>
        {message ? (
          <Text style={[typography.body, { color: colors.textMuted, textAlign: 'center' }]}>
            {message}
          </Text>
        ) : null}
      </View>
      {hasEmptyAction(actionLabel, onAction) && actionLabel !== undefined ? (
        <Button label={actionLabel} variant="secondary" onPress={onAction} />
      ) : null}
      {hasEmptyAction(secondaryActionLabel, onSecondaryAction) &&
      secondaryActionLabel !== undefined ? (
        <Button label={secondaryActionLabel} variant="ghost" onPress={onSecondaryAction} />
      ) : null}
    </View>
  );
}
