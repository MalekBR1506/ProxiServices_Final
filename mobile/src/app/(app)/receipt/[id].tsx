import { useLocalSearchParams } from 'expo-router';

import { ReceiptScreen } from '@/components/receipt/ReceiptScreen';

// Route /receipt/{id}: the receipt of a finished job. The screen is in components/receipt/.
export default function ReceiptRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ReceiptScreen bookingId={id} />;
}
