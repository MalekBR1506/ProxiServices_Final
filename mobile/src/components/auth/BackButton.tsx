import Feather from '@expo/vector-icons/Feather';
import { I18nManager, Pressable } from 'react-native';

import { useTheme } from '@/lib/theme';

import { authStrings } from './strings';

// The round back arrow at the top of the password screens.
export function BackButton({ onPress }: Readonly<{ onPress: () => void }>) {
  const { colors, auth } = useTheme();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={authStrings.back}
      onPress={onPress}
      style={{
        width: auth.backSize,
        height: auth.backSize,
        borderRadius: auth.backSize / 2,
        backgroundColor: colors.surface,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: auth.headerGap,
      }}
    >
      <Feather
        name={I18nManager.isRTL ? 'chevron-right' : 'chevron-left'}
        size={auth.backIconSize}
        color={colors.text}
      />
    </Pressable>
  );
}
