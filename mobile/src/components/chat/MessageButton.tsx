import { useRouter } from 'expo-router';
import type { StyleProp, ViewStyle } from 'react-native';

import { Button } from '@/components/ui';
import { MESSAGE_LABEL, messageAccessibilityLabel } from '@/lib/chat';

// "Message": opens the chat of a booking (/chat/<bookingId>). `name` is the other person, for screen
// readers. Show it only when canOpenChat(booking) is true (lib/chat.ts).
export function MessageButton({
  bookingId,
  name,
  style,
}: Readonly<{ bookingId: string; name: string; style?: StyleProp<ViewStyle> }>) {
  const router = useRouter();

  return (
    <Button
      label={MESSAGE_LABEL}
      variant="secondary"
      size="sm"
      icon="message-circle"
      accessibilityLabel={messageAccessibilityLabel(name)}
      onPress={() => router.push({ pathname: '/chat/[bookingId]', params: { bookingId } })}
      style={style}
      testID={`message-button-${bookingId}`}
    />
  );
}
