import { useEvent } from 'expo';
import { Image } from 'expo-image';
import { useIsFocused } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { Button } from '@/components/ui';
import { getAppLocale } from '@/lib/locale';
import { dur, ease, useReduceMotion } from '@/lib/motion';
import { useTheme } from '@/lib/theme';

import { greetingFor } from './format';
import { HeadlineReveal } from './HeadlineReveal';
import { Reveal } from './Reveal';
import { getHomeStrings } from './strings';

// Bundled craft clip (618 KB, 7 s, no audio) and its poster. Credits: docs/design/media-credits.md.
const heroVideo = require('../../../assets/videos/home-hero.mp4');
const heroPoster = require('../../../assets/images/home-hero-poster.jpg');

type HomeHeroProps = Readonly<{
  // Scroll offset of the page, for the parallax.
  scrollY: SharedValue<number>;
  firstName: string;
  onFind: () => void;
}>;

// Hero of the home screen (docs/design/screens/02-home.png): looping video over its poster, a dark
// gradient, the greeting, the headline and the one terracotta action. The video moves at 0.35x the
// scroll speed. With reduce motion on there is no parallax, no video (the poster only) and no reveal.
export function HomeHero({ scrollY, firstName, onFind }: HomeHeroProps) {
  const strings = getHomeStrings();
  const { colors, typography, spacing, home } = useTheme();
  const reduceMotion = useReduceMotion();
  const focused = useIsFocused();
  const videoOpacity = useSharedValue(0);

  const player = useVideoPlayer(heroVideo, (instance) => {
    instance.loop = true;
    instance.muted = true;
  });
  const { isPlaying } = useEvent(player, 'playingChange', { isPlaying: player.playing });

  // Play only while the tab is shown and reduce motion is off.
  const shouldPlay = focused && !reduceMotion;
  useEffect(() => {
    if (shouldPlay) player.play();
    else player.pause();
  }, [shouldPlay, player]);

  // Show the video over the poster once it plays; it then stays, also when paused on its last frame.
  useEffect(() => {
    if (isPlaying) videoOpacity.set(withTiming(1, { duration: dur.base, easing: ease }));
  }, [isPlaying, videoOpacity]);

  const { parallax, zoomDivisor } = home.hero;
  const mediaStyle = useAnimatedStyle(() => {
    if (reduceMotion) return {};
    const y = Math.max(scrollY.get(), 0);
    return { transform: [{ translateY: y * parallax }, { scale: 1 + y / zoomDivisor }] };
  });
  const videoStyle = useAnimatedStyle(() => ({ opacity: videoOpacity.get() }));

  const stagger = home.reveal.stagger;
  const greetingDelay = home.reveal.startDelay;
  const headlineDelay = greetingDelay + stagger;
  const buttonDelay = headlineDelay + home.reveal.lineStagger * 2 + stagger;

  return (
    <View
      style={{
        height: home.hero.height,
        overflow: 'hidden',
        backgroundColor: colors.primaryDeep,
      }}
    >
      <Animated.View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[
          { position: 'absolute', top: -home.hero.mediaOverflow, start: 0, end: 0, bottom: 0 },
          mediaStyle,
        ]}
      >
        <Image
          source={heroPoster}
          contentFit="cover"
          accessible={false}
          style={StyleSheet.absoluteFill}
        />
        <Animated.View style={[StyleSheet.absoluteFill, videoStyle]}>
          <VideoView
            player={player}
            contentFit="cover"
            nativeControls={false}
            allowsPictureInPicture={false}
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>
      </Animated.View>

      <View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { backgroundImage: home.hero.shade }]}
      />

      <View
        style={{
          position: 'absolute',
          start: spacing.page,
          end: spacing.page,
          bottom: home.hero.copyBottom,
        }}
      >
        <Reveal delay={greetingDelay}>
          <Text
            style={[
              typography.bodyStrong,
              {
                fontSize: home.hero.greetingFontSize,
                color: home.hero.greeting,
                marginBottom: home.hero.greetingGap,
              },
            ]}
          >
            {`${greetingFor(new Date().getHours(), getAppLocale())} ${firstName}`}
          </Text>
        </Reveal>
        <HeadlineReveal lines={strings.headlineLines} delay={headlineDelay} />
        <Reveal delay={buttonDelay} style={{ alignSelf: 'flex-start' }}>
          <Button
            variant="action"
            arrow
            label={strings.findCraftsman}
            accessibilityHint={strings.findCraftsmanHint}
            onPress={onFind}
            style={{ marginTop: home.hero.buttonMarginTop }}
          />
        </Reveal>
      </View>
    </View>
  );
}
