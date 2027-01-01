import { Image, type ImageSource } from 'expo-image';
import { useState } from 'react';
import { Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { mediaUrl } from '@/lib/api';
import { useTheme } from '@/lib/theme';

export type AvatarSize = 'sm' | 'md' | 'lg' | 'xl';

export type AvatarProps = Readonly<{
  // Full name: used for the initials and as the accessibility label.
  name: string;
  // Photo. Without it (or if it fails to load) the initials are shown.
  source?: ImageSource | string | null;
  size?: AvatarSize;
  // Arched top (a half circle on top, small corners at the bottom), like the door-shaped photos.
  arched?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}>;

function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const letters = words.length > 1 ? [words[0], words[words.length - 1]] : words;
  return letters
    .map((word) => Array.from(word)[0] ?? '')
    .join('')
    .toUpperCase();
}

export function Avatar({ name, source, size = 'md', arched = false, style, testID }: AvatarProps) {
  const { colors, typography, radius, avatar, isDark } = useTheme();
  const [failed, setFailed] = useState(false);

  const side = avatar.sizes[size];
  const shape: ViewStyle = arched
    ? {
        borderTopLeftRadius: side / 2,
        borderTopRightRadius: side / 2,
        borderBottomLeftRadius: avatar.archBottomRadius,
        borderBottomRightRadius: avatar.archBottomRadius,
      }
    : { borderRadius: radius.full };

  const showPhoto = Boolean(source) && !failed;

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={name}
      testID={testID}
      style={[
        {
          width: side,
          height: side,
          overflow: 'hidden',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: colors.surfaceAlt,
        },
        shape,
        style,
      ]}
    >
      {showPhoto ? (
        <Image
          source={typeof source === 'string' ? mediaUrl(source) : (source as ImageSource)}
          contentFit="cover"
          accessibilityIgnoresInvertColors
          onError={() => setFailed(true)}
          style={{ width: side, height: side }}
        />
      ) : (
        <Text
          style={[
            typography.number,
            {
              fontSize: Math.round(side * avatar.initialsRatio),
              // primaryDeep2 is the design colour on the light avatar; it would vanish on the dark one.
              color: isDark ? colors.text : colors.primaryDeep2,
            },
          ]}
        >
          {initialsOf(name)}
        </Text>
      )}
    </View>
  );
}
