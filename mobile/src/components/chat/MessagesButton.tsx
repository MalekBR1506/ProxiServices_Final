import Feather from '@expo/vector-icons/Feather';
import { useRouter } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { badgeLabel } from '@/lib/notifications';
import { minTouchTarget, useTheme } from '@/lib/theme';

import { useUnreadTotal } from './useUnreadTotal';

// The entry of the conversations inbox, with the number of unread messages. It sits beside the title
// of Réservations, Demandes and Alertes.
export function MessagesButton() {
  const router = useRouter();
  const { t } = useTranslation();
  const { colors, typography, radius, tabBar } = useTheme();
  const unread = useUnreadTotal();
  const badge = badgeLabel(unread);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        unread > 0
          ? `${t('messages.title')}, ${t('messages.unread', { count: unread })}`
          : t('messages.title')
      }
      onPress={() => router.push('/messages')}
      testID="messages-button"
      style={{
        width: minTouchTarget,
        height: minTouchTarget,
        borderRadius: radius.full,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.surface,
      }}
    >
      <Feather name="message-circle" size={22} color={colors.text} />
      {badge === null || badge === undefined ? null : (
        <View
          style={{
            position: 'absolute',
            top: 0,
            end: 0,
            minWidth: tabBar.badgeSize,
            height: tabBar.badgeSize,
            borderRadius: radius.full,
            paddingHorizontal: 4,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: colors.primary,
          }}
        >
          <Text style={[typography.tiny, { color: colors.onPrimary }]}>{badge}</Text>
        </View>
      )}
    </Pressable>
  );
}
