import { Text, View } from 'react-native';

import { Avatar, Badge, StatRow } from '@/components/ui';
import type { PublicProvider } from '@/lib/providers';
import { useTheme } from '@/lib/theme';

import { providerStats } from './stats';
import type { ProviderStrings } from './strings';

// The face of the provider (the initials without a photo, or when it can not be loaded), the
// "verified" line with the trade, the name, the delegation and the stats row
// (docs/design/screens/04-provider.png, without the facts the API does not have).
export function ProviderHeader({
  provider,
  strings,
}: Readonly<{ provider: PublicProvider; strings: ProviderStrings }>) {
  const { colors, typography, spacing } = useTheme();
  const trade = provider.categories.map(strings.categoryName).join(' · ');

  return (
    <View style={{ gap: spacing.lg }}>
      <Avatar
        key={provider.avatarUrl ?? 'initials'}
        name={provider.name}
        source={provider.avatarUrl}
        size="xl"
        arched
      />
      <Badge
        variant="trade"
        icon="shield"
        label={trade === '' ? strings.verified : `${strings.verified} · ${trade}`}
      />
      <View style={{ gap: spacing.xs }}>
        <Text accessibilityRole="header" style={[typography.title, { color: colors.text }]}>
          {provider.name}
        </Text>
        {provider.delegation !== '' ? (
          <Text style={[typography.body, { color: colors.textMuted }]}>{provider.delegation}</Text>
        ) : null}
      </View>
      <StatRow stats={providerStats(provider, strings)} />
    </View>
  );
}
