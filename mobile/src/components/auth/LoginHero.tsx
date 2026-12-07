import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/lib/theme';

import { authStrings } from './strings';

const photo = require('../../../assets/images/login-hero.jpg');

// Photo at the top of the login screen (docs/design/screens/10-login.png): the logo in spaced
// capitals over a soft dark band. The photo is decorative; the logo is the only text.
export function LoginHero() {
  const { typography, auth } = useTheme();

  return (
    <View style={{ height: auth.hero.height }}>
      <Image source={photo} contentFit="cover" accessible={false} style={StyleSheet.absoluteFill} />
      <View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { backgroundImage: auth.hero.scrim }]}
      />
      <Text
        accessibilityRole="header"
        style={[
          typography.logo,
          { color: auth.onDark, textAlign: 'center', marginTop: auth.hero.logoTop },
        ]}
      >
        {authStrings.logo}
      </Text>
    </View>
  );
}
