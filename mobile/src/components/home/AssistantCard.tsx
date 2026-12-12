import Feather from '@expo/vector-icons/Feather';
import { BlurView } from 'expo-blur';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { useReduceMotion, spring } from '@/lib/motion';
import { useTheme } from '@/lib/theme';

import { Reveal } from './Reveal';
import { getHomeStrings } from './strings';

// The glass card that overlaps the bottom of the hero and opens the AI assistant
// (docs/design/screens/02-home.png). Its button is terracotta, as in the design.
export function AssistantCard({
  onPress,
  delay,
}: Readonly<{ onPress: () => void; delay: number }>) {
  const strings = getHomeStrings();
  const { colors, typography, shadows, button, home } = useTheme();
  const reduceMotion = useReduceMotion();
  const press = useSharedValue(1);

  const pressStyle = useAnimatedStyle(() => ({ transform: [{ scale: press.get() }] }));
  const setPressed = (pressed: boolean) => {
    const target = pressed ? button.pressScale : 1;
    press.set(reduceMotion ? target : withSpring(target, spring));
  };

  const { assistant } = home;
  // Android has no blur here: the glass colour is nearly opaque, so the card stays readable.
  const blurs = Platform.OS !== 'android';

  return (
    <Reveal
      delay={delay}
      style={{ marginTop: -assistant.overlap, marginHorizontal: assistant.marginHorizontal }}
    >
      <Animated.View
        style={[
          { borderRadius: assistant.radius, backgroundColor: colors.glass },
          shadows.floatingSearch,
          pressStyle,
        ]}
      >
        <View style={{ borderRadius: assistant.radius, overflow: 'hidden' }}>
          {blurs ? (
            <BlurView
              intensity={assistant.blurIntensity}
              tint="light"
              style={StyleSheet.absoluteFill}
            />
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${strings.assistantTitle} ${strings.assistantSubtitle}`}
            accessibilityHint={strings.assistantHint}
            onPress={onPress}
            onPressIn={() => setPressed(true)}
            onPressOut={() => setPressed(false)}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: assistant.gap,
              padding: assistant.padding,
              paddingStart: assistant.paddingStart,
            }}
          >
            <View style={{ flex: 1 }}>
              <Text
                style={[
                  typography.bodyStrong,
                  { fontSize: assistant.titleFontSize, color: assistant.ink },
                ]}
              >
                {strings.assistantTitle}
              </Text>
              <Text
                style={[
                  typography.small,
                  { fontSize: assistant.subtitleFontSize, color: assistant.inkMuted },
                ]}
              >
                {strings.assistantSubtitle}
              </Text>
            </View>
            <View
              style={{
                width: assistant.goSize,
                height: assistant.goSize,
                borderRadius: assistant.goRadius,
                backgroundColor: colors.accent,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Feather name="loader" size={assistant.goIconSize} color={colors.onAccent} />
            </View>
          </Pressable>
        </View>
      </Animated.View>
    </Reveal>
  );
}
