import { useTranslation } from 'react-i18next';

import { PlaceholderScreen } from '@/components/navigation/PlaceholderScreen';

export default function BookingsScreen() {
  const { t } = useTranslation();
  return <PlaceholderScreen title={t('tabs.client.bookings')} />;
}
