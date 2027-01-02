import Feather from '@expo/vector-icons/Feather';
import { useState } from 'react';
import { I18nManager, PanResponder, Pressable, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { Button } from '@/components/ui';
import { dur, useReduceMotion } from '@/lib/motion';
import { minTouchTarget, radius, useTheme } from '@/lib/theme';

import {
  isLastSlide,
  moveTo,
  pageLabel,
  SLIDE_COUNT,
  swipeStep,
  WELCOME_NAME,
  welcomeSlide,
  welcomeStrings,
} from './welcome';

// The logo block: the clock in a round olive badge, the name right under it. It is the same on every
// slide. It is one small component so it is easy to swap for the final logo files.
const BADGE = 84;
const DOT = 8;
const DOT_ACTIVE = 24;

function WelcomeLogo() {
  const { colors, typography, spacing } = useTheme();
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={WELCOME_NAME}
      style={{ alignItems: 'center', gap: spacing.md }}
    >
      <View
        style={{
          width: BADGE,
          height: BADGE,
          borderRadius: BADGE / 2,
          backgroundColor: colors.primary,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Feather name="clock" size={40} color={colors.onPrimary} />
      </View>
      <Text style={[typography.title, { color: colors.text }]}>{WELCOME_NAME}</Text>
    </View>
  );
}

// The first screen of the first launch: the logo, 3 slides (swipe, or "Suivant"), the dots, and
// "Passer". Step 2 adds the two account buttons; for now the end of the slides opens the login.
export function WelcomeSlides({ onDone }: Readonly<{ onDone: () => void }>) {
  const { colors, typography, spacing } = useTheme();
  const reduceMotion = useReduceMotion();
  const [index, setIndex] = useState(0);
  // The swipe: a horizontal move of more than SWIPE_DISTANCE changes the slide. The direction follows the
  // language (I18nManager is read when the finger is lifted, not when the screen is drawn).
  const [swipe] = useState(() =>
    PanResponder.create({
      onMoveShouldSetPanResponder: (_event, gesture) =>
        Math.abs(gesture.dx) > 12 && Math.abs(gesture.dx) > Math.abs(gesture.dy),
      onPanResponderRelease: (_event, gesture) => {
        const step = swipeStep(gesture.dx, I18nManager.isRTL);
        setIndex((current) => moveTo(current, step));
      },
    }),
  );

  const slide = welcomeSlide(index);
  const last = isLastSlide(index);
  const goForward = () => {
    if (last) onDone();
    else setIndex((current) => moveTo(current, 1));
  };

  return (
    <View
      {...swipe.panHandlers}
      style={{ flex: 1, paddingBottom: spacing.lg }}
      testID="welcome-slides"
    >
      <View style={{ alignItems: 'flex-end', minHeight: minTouchTarget }}>
        {last ? null : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={welcomeStrings.skip}
            onPress={onDone}
            hitSlop={spacing.sm}
            style={{
              minHeight: minTouchTarget,
              minWidth: minTouchTarget,
              justifyContent: 'center',
              alignItems: 'center',
              paddingHorizontal: spacing.md,
            }}
          >
            <Text style={[typography.bodyStrong, { color: colors.accentText }]}>
              {welcomeStrings.skip}
            </Text>
          </Pressable>
        )}
      </View>

      <View style={{ flex: 1, justifyContent: 'center', gap: spacing.xxl }}>
        <WelcomeLogo />
        <Animated.View
          key={index}
          entering={reduceMotion ? undefined : FadeIn.duration(dur.base)}
          accessibilityLiveRegion="polite"
          style={{ gap: spacing.md, alignItems: 'center', paddingHorizontal: spacing.md }}
        >
          <Text
            accessibilityRole="header"
            style={[typography.title, { color: colors.text, textAlign: 'center' }]}
          >
            {slide.title}
          </Text>
          <Text style={[typography.body, { color: colors.textMuted, textAlign: 'center' }]}>
            {slide.text}
          </Text>
        </Animated.View>
      </View>

      <View style={{ gap: spacing.xl }}>
        <View
          accessible
          accessibilityLabel={pageLabel(index)}
          style={{ flexDirection: 'row', justifyContent: 'center', gap: spacing.sm }}
        >
          {Array.from({ length: SLIDE_COUNT }, (_unused, dot) => (
            <View
              key={dot}
              style={{
                width: dot === index ? DOT_ACTIVE : DOT,
                height: DOT,
                borderRadius: radius.full,
                backgroundColor: dot === index ? colors.accent : colors.line,
              }}
            />
          ))}
        </View>
        <Button
          variant="action"
          arrow
          label={last ? welcomeStrings.start : welcomeStrings.next}
          onPress={goForward}
        />
      </View>
    </View>
  );
}
