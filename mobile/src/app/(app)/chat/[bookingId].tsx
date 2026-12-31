import { useLocalSearchParams } from 'expo-router';

import { ChatScreen } from '@/components/chat/ChatScreen';

// The chat of a booking (/chat/<bookingId>), for its client and its provider. A route of the (app)
// group: any logged-in user may open it, and the server answers 404 to anybody else than the two.
export default function ChatRoute() {
  const { bookingId } = useLocalSearchParams<{ bookingId: string }>();
  return <ChatScreen key={bookingId} bookingId={bookingId} />;
}
