import Feather from '@expo/vector-icons/Feather';
import { Image, type ImageSource } from 'expo-image';
import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { Card } from '@/components/ui';
import { spring, useReduceMotion } from '@/lib/motion';
import { useTheme } from '@/lib/theme';

type RoleCardProps = Readonly<{
  label: string;
  photo: ImageSource;
  selected: boolean;
  onSelect: () => void;
}>;

// One of the two photo cards of the register screen (docs/design/screens/11-register.png). It is a
// radio button: the selected card gets an olive border and a tick. The photo is decorative.
export function RoleCard({ label, photo, selected, onSelect }: RoleCardProps) {
  const { colors, typography, button, auth } = useTheme();
  const reduceMotion = useReduceMotion();
  const press = useSharedValue(1);
  const tick = useSharedValue(selected ? 1 : 0);

  useEffect(() => {
    const target = selected ? 1 : 0;
    tick.set(reduceMotion ? target : withSpring(target, spring));
  }, [selected, reduceMotion, tick]);

  const pressStyle = useAnimatedStyle(() => ({ transform: [{ scale: press.get() }] }));
  const tickStyle = useAnimatedStyle(() => ({ transform: [{ scale: tick.get() }] }));

  const setPressed = (pressed: boolean) => {
    const target = pressed ? button.pressScale : 1;
    press.set(reduceMotion ? target : withSpring(target, spring));
  };

  const { role } = auth;

  return (
    <Animated.View style={[{ flex: 1 }, pressStyle]}>
      <Pressable
        accessibilityRole="radio"
        accessibilityLabel={label}
        accessibilityState={{ selected, checked: selected }}
        onPress={onSelect}
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
      >
        <Card
          flush
          style={{
            height: role.height,
            borderRadius: role.radius,
            borderWidth: role.borderWidth,
            borderColor: selected ? colors.primary : 'transparent',
          }}
        >
          <Image
            source={photo}
            contentFit="cover"
            accessible={false}
            style={StyleSheet.absoluteFill}
          />
          <View
            style={{
              position: 'absolute',
              start: 0,
              end: 0,
              bottom: 0,
              paddingTop: role.captionPaddingTop,
              paddingHorizontal: role.captionPadding,
              paddingBottom: role.captionPadding,
              backgroundImage: role.scrim,
            }}
          >
            <Text
              style={[
                typography.heading,
                {
                  fontSize: role.captionFontSize,
                  lineHeight: role.captionLineHeight,
                  color: auth.onDark,
                },
              ]}
            >
              {label}
            </Text>
          </View>
          <Animated.View
            style={[
              {
                position: 'absolute',
                top: role.tickInset,
                end: role.tickInset,
                width: role.tickSize,
                height: role.tickSize,
                borderRadius: role.tickSize / 2,
                backgroundColor: colors.primary,
                alignItems: 'center',
                justifyContent: 'center',
              },
              tickStyle,
            ]}
          >
            <Feather name="check" size={role.tickIconSize} color={colors.onPrimary} />
          </Animated.View>
        </Card>
      </Pressable>
    </Animated.View>
  );
}
