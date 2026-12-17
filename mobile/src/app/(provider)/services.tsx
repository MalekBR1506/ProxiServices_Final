import { Text } from 'react-native';

import { ServicesSection } from '@/components/provider/ServicesSection';
import { serviceStrings } from '@/components/provider/services';
import { Screen } from '@/components/ui';
import { useTheme } from '@/lib/theme';

// Services tab of a provider: what they offer, with a price range. Add and edit in a sheet, delete with
// a confirmation (the routes /api/provider/services, docs/api-contract.md "Provider services").
export default function ServicesScreen() {
  const { colors, typography, spacing } = useTheme();
  return (
    <Screen tabBar contentStyle={{ gap: spacing.lg }}>
      <Text accessibilityRole="header" style={[typography.title, { color: colors.text }]}>
        {serviceStrings.title}
      </Text>
      <ServicesSection />
    </Screen>
  );
}
