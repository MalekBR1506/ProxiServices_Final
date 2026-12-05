import { useLocalSearchParams, useRouter } from 'expo-router';
import { Text } from 'react-native';

import { PlaceholderScreen } from '@/components/navigation/PlaceholderScreen';
import { Button } from '@/components/ui';
import { useTheme } from '@/lib/theme';

// PLACEHOLDER: the real provider screen (photos, services, booking) is a later task. It only has to
// open without crashing from a provider card. `id` is the id of the provider profile.
export default function ProviderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { colors, typography } = useTheme();

  return (
    <PlaceholderScreen title="Artisan" withTabBar={false}>
      <Text selectable style={[typography.small, { color: colors.textMuted }]}>
        {id}
      </Text>
      <Button variant="secondary" label="Retour" onPress={() => router.back()} />
    </PlaceholderScreen>
  );
}
