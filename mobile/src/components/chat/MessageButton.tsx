import { useRouter } from 'expo-router';
import { Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { Button } from '@/components/ui';
import { MESSAGE_LABEL, messageAccessibilityLabel } from '@/lib/chat';
import { badgeLabel } from '@/lib/notifications';
import { useTheme } from '@/lib/theme';

import { useUnreadMessages } from './useUnreadMessages';

// "Message": opens the chat of a booking (/chat/<bookingId>), with the number of unread messages.
// `name` is the other person, for screen readers. Show it only when canOpenChat(booking) is true
// (lib/chat.ts).
export function MessageButton({
  bookingId,
  name,
  style,
}: Readonly<{ bookingId: string; name: string; style?: StyleProp<ViewStyle> }>) {
  const router = useRouter();
  const { colors, typography, tabBar } = useTheme();
  const unread = useUnreadMessages(bookingId);
  const badge = badgeLabel(unread);

  return (
    <View style={style}>
      <Button
        label={MESSAGE_LABEL}
        variant="secondary"
        size="sm"
        icon="message-circle"
        accessibilityLabel={messageAccessibilityLabel(name, unread)}
        onPress={() => router.push({ pathname: '/chat/[bookingId]', params: { bookingId } })}
        testID={`message-button-${bookingId}`}
      />
      {badge === null ? null : (
        // The number is already in the label of the button.
        <View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{
            position: 'absolute',
            top: tabBar.badgeOffsetTop,
            end: 0,
            minWidth: tabBar.badgeSize,
            height: tabBar.badgeSize,
            borderRadius: tabBar.badgeSize / 2,
            paddingHorizontal: 4,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: colors.accent,
          }}
        >
          <Text
            numberOfLines={1}
            style={[
              typography.tiny,
              {
                color: colors.onAccent,
                fontSize: tabBar.badgeFontSize,
                lineHeight: tabBar.badgeSize,
              },
            ]}
          >
            {badge}
          </Text>
        </View>
      )}
    </View>
  );
}
