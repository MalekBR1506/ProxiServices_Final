import Feather from '@expo/vector-icons/Feather';
import { useRouter } from 'expo-router';
import { I18nManager, Text, View } from 'react-native';

import { Card } from '@/components/ui';
import { useAppLocale } from '@/lib/locale';
import { useTheme } from '@/lib/theme';

import { getSettingsStrings } from './settingsStrings';

// The "Notifications" row of the Profil tab of a client and of a provider. It opens the screen
// app/(app)/notification-settings.tsx.
export function NotificationSettingsRow() {
  const router = useRouter();
  const { colors, typography, spacing } = useTheme();
  const locale = useAppLocale();
  const strings = getSettingsStrings(locale);

  return (
    <Card
      size="sm"
      onPress={() => router.push('/notification-settings')}
      accessibilityLabel={strings.title}
      testID="notification-settings-row"
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <Feather name="bell" size={22} color={colors.text} />
        <Text style={[typography.bodyStrong, { color: colors.text, flex: 1 }]}>
          {strings.title}
        </Text>
        <Feather
          name={I18nManager.isRTL ? 'chevron-left' : 'chevron-right'}
          size={22}
          color={colors.textMuted}
        />
      </View>
    </Card>
  );
}
