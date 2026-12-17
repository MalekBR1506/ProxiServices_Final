import { RefreshControl, Text } from 'react-native';

import { ServicesSection } from '@/components/provider/ServicesSection';
import { serviceStrings } from '@/components/provider/services';
import { useServices } from '@/components/provider/useServices';
import { Screen } from '@/components/ui';
import { useTheme } from '@/lib/theme';

// Services tab of a provider: what they offer, with a price range. Add and edit in a sheet, delete with
// a confirmation (the routes /api/provider/services, docs/api-contract.md "Provider services").
// Pulling the screen down reloads the list quietly.
export default function ServicesScreen() {
  const { colors, typography, spacing } = useTheme();
  const services = useServices();
  return (
    <Screen
      tabBar
      contentStyle={{ gap: spacing.lg }}
      refreshControl={
        <RefreshControl
          refreshing={services.refreshing}
          onRefresh={services.refresh}
          tintColor={colors.primary}
          colors={[colors.primary]}
        />
      }
    >
      <Text accessibilityRole="header" style={[typography.title, { color: colors.text }]}>
        {serviceStrings.title}
      </Text>
      <ServicesSection services={services} />
    </Screen>
  );
}
