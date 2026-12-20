import { useLocalSearchParams } from 'expo-router';

import { ReviewScreen } from '@/components/reviews/ReviewScreen';

// The review of one booking (opened from "Laisser un avis" on the client's bookings).
export default function ReviewRoute() {
  const { bookingId } = useLocalSearchParams<{ bookingId: string }>();
  return <ReviewScreen bookingId={bookingId} />;
}
