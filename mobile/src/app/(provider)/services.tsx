import { useTranslation } from 'react-i18next';

import { PlaceholderScreen } from '@/components/navigation/PlaceholderScreen';

export default function ServicesScreen() {
  const { t } = useTranslation();
  return <PlaceholderScreen title={t('tabs.provider.services')} />;
}
