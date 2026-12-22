import { useTranslation } from 'react-i18next';
import { RefreshControl, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ServicesSection } from '@/components/provider/ServicesSection';
import { serviceKeys } from '@/components/provider/services';
import { useServices } from '@/components/provider/useServices';
import { Screen } from '@/components/ui';
import { textsWith } from '@/i18n/live';
import { useTheme } from '@/lib/theme';

// Services tab of a provider: what they offer, with a price range. Add and edit in a sheet, delete with
// a confirmation (the routes /api/provider/services, docs/api-contract.md "Provider services").
// Pulling the screen down reloads the list quietly.
export default function ServicesScreen() {
  const { t } = useTranslation();
  const serviceTexts = textsWith(t, serviceKeys);
  const { colors, typography, spacing } = useTheme();
  const insets = useSafeAreaInsets();
  const services = useServices();
  return (
    <Screen
      tabBar
      contentStyle={{ gap: spacing.lg }}
      refreshControl={
        <RefreshControl
          refreshing={services.refreshing}
          onRefresh={services.refresh}
          tintColor={colors.text}
          colors={[colors.primary]}
          progressBackgroundColor={colors.surface}
          progressViewOffset={insets.top}
        />
      }
    >
      <Text accessibilityRole="header" style={[typography.title, { color: colors.text }]}>
        {serviceTexts.title}
      </Text>
      <ServicesSection services={services} />
    </Screen>
  );
}
