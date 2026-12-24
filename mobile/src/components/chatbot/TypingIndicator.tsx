import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { chatPalette } from '@/components/chatbot/chat-palette';
import { dur, ease, useReduceMotion } from '@/lib/motion';
import { useTheme } from '@/lib/theme';

// The delay between two dots, so they pulse one after the other.
const STAGGER_MS = 160;

function Dot({ index, color, still }: Readonly<{ index: number; color: string; still: boolean }>) {
  const { spacing, radius } = useTheme();
  const opacity = useSharedValue(0.35);

  // Opacity only, one dot after the other. With reduce motion the dots stay still.
  useEffect(() => {
    if (still) {
      opacity.set(0.6);
      return;
    }
    const step = { duration: dur.fast, easing: ease };
    opacity.set(
      withDelay(
        index * STAGGER_MS,
        withRepeat(withSequence(withTiming(1, step), withTiming(0.35, step)), -1),
      ),
    );
  }, [index, still, opacity]);

  const animated = useAnimatedStyle(() => ({ opacity: opacity.get() }));

  return (
    <Animated.View
      style={[
        {
          width: spacing.sm,
          height: spacing.sm,
          borderRadius: radius.full,
          backgroundColor: color,
        },
        animated,
      ]}
    />
  );
}

// "The assistant is writing": three dots in an assistant bubble, shown while a message is on its way.
export function TypingIndicator() {
  const { t } = useTranslation();
  const { colors, isDark, spacing, radius } = useTheme();
  const palette = chatPalette(colors, isDark);
  const reduceMotion = useReduceMotion();

  return (
    <View
      accessible
      accessibilityLabel={t('chat.typing')}
      accessibilityLiveRegion="polite"
      testID="chat-typing"
      style={{
        alignSelf: 'flex-start',
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.xs,
        paddingVertical: spacing.lg,
        paddingHorizontal: spacing.lg,
        borderRadius: radius.quote,
        borderBottomStartRadius: spacing.xs,
        backgroundColor: palette.botBubble,
        borderWidth: 1,
        borderColor: palette.botBubbleBorder,
      }}
    >
      <Dot index={0} color={palette.typingDot} still={reduceMotion} />
      <Dot index={1} color={palette.typingDot} still={reduceMotion} />
      <Dot index={2} color={palette.typingDot} still={reduceMotion} />
    </View>
  );
}
