import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import { dur, ease, useReduceMotion } from '@/lib/motion';
import { useTheme } from '@/lib/theme';

function HeadlineLine({ text, delay }: Readonly<{ text: string; delay: number }>) {
  const { typography, home } = useTheme();
  const reduceMotion = useReduceMotion();
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.set(
      reduceMotion ? 1 : withDelay(delay, withTiming(1, { duration: dur.slow, easing: ease })),
    );
  }, [reduceMotion, delay, progress]);

  const pad = home.hero.lineMaskPadding;
  const hidden = typography.display.lineHeight + pad * 2;
  const textStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - progress.get()) * hidden }],
  }));

  // The mask clips the text while it slides up. Its padding (and the opposite negative margin)
  // keeps ascenders and descenders visible without changing the line spacing.
  return (
    <View style={{ overflow: 'hidden', paddingVertical: pad, marginVertical: -pad }}>
      <Animated.Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={home.hero.headlineMinFontScale}
        style={[typography.display, { color: home.onDark }, textStyle]}
      >
        {text}
      </Animated.Text>
    </View>
  );
}

// The two-line headline of the hero, revealed line by line (90 ms apart, proxiservice-motion).
export function HeadlineReveal({
  lines,
  delay,
}: Readonly<{ lines: readonly string[]; delay: number }>) {
  const { home } = useTheme();

  return (
    <View accessible accessibilityRole="header" accessibilityLabel={lines.join(' ')}>
      {lines.map((line, index) => (
        <HeadlineLine key={line} text={line} delay={delay + index * home.reveal.lineStagger} />
      ))}
    </View>
  );
}
